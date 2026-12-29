package com.orbit.tv

import java.io.ByteArrayOutputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket

/**
 * A tiny web server on the local network that lets a phone fill in Orbit's settings (the QR code on the Settings
 * screen points at it). Nothing leaves the home network. It serves one page and takes one JSON post, both only
 * with the secret token from the QR code, and is only running while the setup dialog is open: the app stops it once a
 * save has been accepted, and it stops by itself after `lifetimeMs` whatever the app does.
 *
 * This is plain http, so what passes through is already encrypted: the page and the post are sealed with a key that is
 * in the QR code but never sent (src/lib/setupSeal.ts). This class sees neither the key nor the contents.
 */
class SetupServer(private val page: String, private val lifetimeMs: Long = LIFETIME_MS, private val onSaved: (String) -> Unit) {
  @Volatile private var server: ServerSocket? = null
  private val token: String = ByteArray(16).also { java.security.SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }

  /** Starts listening and returns the address the phone should open, with the secret token (e.g. http://192.168.1.20:41234/?t=9f2c...). */
  fun start(): String {
    val s = ServerSocket(0)
    server = s
    val until = System.nanoTime() + lifetimeMs * 1_000_000
    Thread {
      while (!s.isClosed) {
        try {
          val left = (until - System.nanoTime()) / 1_000_000
          if (left <= 0) break
          s.soTimeout = left.toInt().coerceAtLeast(1)
          val c = s.accept()
          Thread { handle(c) }.start()
        } catch (e: Exception) {
          break // closed, or out of time
        }
      }
      try { s.close() } catch (e: Exception) { /* already closed */ }
    }.start()
    return "http://${localAddress() ?: "0.0.0.0"}:${s.localPort}/?t=$token"
  }

  fun stop() {
    try { server?.close() } catch (e: Exception) { /* already closed */ }
    server = null
  }

  private fun handle(c: Socket) {
    c.use {
      try {
        c.soTimeout = 10_000
        val input = c.getInputStream().buffered()
        val head = readHead(input) ?: return
        val lines = head.split("\r\n")
        val parts = lines[0].split(" ")
        if (parts.size < 2) return
        val method = parts[0]
        val target = parts[1]
        val query = target.substringAfter('?', "")
        val path = target.substringBefore('?')
        val ok = query.split('&').any { it == "t=$token" }
        if (!ok) { respond(c, 403, "text/plain", "Scan the code on the TV again."); return }
        when {
          method == "GET" && path == "/" -> respond(c, 200, "text/html; charset=utf-8", page)
          method == "POST" && path == "/save" -> {
            val len = lines.firstOrNull { it.startsWith("content-length:", ignoreCase = true) }?.substringAfter(':')?.trim()?.toIntOrNull() ?: 0
            if (len <= 0 || len > MAX_BODY) { respond(c, 400, "text/plain", "Bad request"); return }
            val body = ByteArray(len)
            var read = 0
            while (read < len) {
              val n = input.read(body, read, len - read)
              if (n < 0) break
              read += n
            }
            if (server == null) { respond(c, 403, "text/plain", "Scan the code on the TV again."); return }
            onSaved(String(body, 0, read, Charsets.UTF_8))
            respond(c, 200, "application/json", "{\"ok\":true}")
          }
          else -> respond(c, 404, "text/plain", "Not found")
        }
      } catch (e: Exception) {
        // a phone that went away mid-request is not worth reporting
      }
    }
  }

  private fun readHead(input: java.io.InputStream): String? {
    val buf = ByteArrayOutputStream()
    var last4 = 0
    while (buf.size() < MAX_HEAD) {
      val b = input.read()
      if (b < 0) return null
      buf.write(b)
      last4 = (last4 shl 8) or b
      if (last4 == 0x0D0A0D0A) return buf.toString("UTF-8").trimEnd()
    }
    return null
  }

  private fun respond(c: Socket, code: Int, type: String, body: String) {
    val bytes = body.toByteArray(Charsets.UTF_8)
    val status = when (code) { 200 -> "OK"; 400 -> "Bad Request"; 403 -> "Forbidden"; else -> "Not Found" }
    val out = c.getOutputStream()
    out.write("HTTP/1.1 $code $status\r\nContent-Type: $type\r\nContent-Length: ${bytes.size}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n".toByteArray())
    out.write(bytes)
    out.flush()
  }

  /** The TV's address on the home network (Wi-Fi or Ethernet), not loopback or a mobile link. */
  private fun localAddress(): String? =
    NetworkInterface.getNetworkInterfaces().toList()
      .filter { it.isUp && !it.isLoopback }
      .flatMap { it.inetAddresses.toList() }
      .filterIsInstance<Inet4Address>()
      .firstOrNull { it.isSiteLocalAddress }
      ?.hostAddress

  companion object {
    const val LIFETIME_MS = 10 * 60_000L // the same as LIFETIME_MS in src/lib/phoneSetupNative.ts
    private const val MAX_HEAD = 16 * 1024
    private const val MAX_BODY = 64 * 1024
  }
}
