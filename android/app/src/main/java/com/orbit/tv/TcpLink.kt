package com.orbit.tv

import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket

/**
 * One outgoing TCP connection, used for the MQTT link to Home Assistant's broker (see src/lib/mqtt). The bytes mean
 * nothing here: they are passed to and from JavaScript as they are. Reading runs on its own thread and ends with exactly
 * one onClosed call, whether the broker hung up, the network dropped or close() was called.
 */
class TcpLink(
  private val onData: (ByteArray) -> Unit,
  private val onClosed: (String?) -> Unit,
) {
  @Volatile private var socket: Socket? = null
  @Volatile private var closedByUs = false

  /** Connects (blocking, so call it off the main thread). Throws if the broker can't be reached within the timeout. */
  fun open(host: String, port: Int) {
    val s = Socket()
    s.tcpNoDelay = true
    s.keepAlive = true
    s.connect(InetSocketAddress(host, port), CONNECT_TIMEOUT_MS)
    socket = s
    Thread {
      var why: String? = null
      try {
        val input = s.getInputStream()
        val buf = ByteArray(4096)
        while (true) {
          val n = input.read(buf)
          if (n < 0) break
          onData(buf.copyOf(n))
        }
        if (!closedByUs) why = "The broker closed the connection"
      } catch (e: IOException) {
        if (!closedByUs) why = e.message ?: "The connection to the broker was lost"
      }
      try { s.close() } catch (e: IOException) { /* already closed */ }
      onClosed(if (closedByUs) null else why)
    }.start()
  }

  /** Called from JS, which sends one packet at a time: the write is short and the socket is ours alone. */
  @Synchronized
  fun write(bytes: ByteArray) {
    val out = socket?.getOutputStream() ?: throw IOException("Not connected")
    out.write(bytes)
    out.flush()
  }

  fun close() {
    closedByUs = true
    try { socket?.close() } catch (e: IOException) { /* already closed */ }
  }

  companion object {
    private const val CONNECT_TIMEOUT_MS = 8_000
  }
}
