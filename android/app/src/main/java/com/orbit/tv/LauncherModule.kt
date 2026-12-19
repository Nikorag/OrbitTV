package com.orbit.tv

import android.content.Intent
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.ByteArrayOutputStream

/**
 * Lists the apps installed on the TV that can be launched, gives their icons, and starts them.
 * Used by the Apps screen. (Package visibility comes from the <queries> block in the manifest.)
 */
class LauncherModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

  override fun getName(): String = NAME

  /** Everything with a TV (leanback) or ordinary launcher entry, except Orbit itself. One entry per package. */
  private fun launchable(): List<ResolveInfo> {
    val pm = ctx.packageManager
    val tv = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER), 0)
    val phone = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
    return (tv + phone)
      .filter { it.activityInfo.packageName != ctx.packageName }
      .distinctBy { it.activityInfo.packageName }
  }

  @ReactMethod
  fun getApps(promise: Promise) {
    Thread {
      try {
        val pm = ctx.packageManager
        val apps = launchable()
          .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
          .sortedBy { it.second.lowercase() }
        val out = Arguments.createArray()
        for ((id, label) in apps) {
          val m = Arguments.createMap()
          m.putString("id", id)
          m.putString("label", label)
          out.pushMap(m)
        }
        promise.resolve(out)
      } catch (e: Exception) {
        promise.reject("E_APPS", e)
      }
    }.start()
  }

  /** The app's icon as a PNG data URI (null if it has none). */
  @ReactMethod
  fun getIcon(id: String, promise: Promise) {
    Thread {
      try {
        val pm = ctx.packageManager
        val ri = launchable().firstOrNull { it.activityInfo.packageName == id }
        val drawable = ri?.loadIcon(pm) ?: pm.getApplicationIcon(id)
        val size = 256
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        drawable.setBounds(0, 0, size, size)
        drawable.draw(canvas)
        val bytes = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 100, bytes)
        bmp.recycle()
        promise.resolve("data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP))
      } catch (e: Exception) {
        promise.resolve(null)
      }
    }.start()
  }

  /** Starts the app (its TV launch screen if it has one). Resolves false if it can't be started. */
  @ReactMethod
  fun launch(id: String, promise: Promise) {
    try {
      val pm = ctx.packageManager
      val intent = pm.getLeanbackLaunchIntentForPackage(id) ?: pm.getLaunchIntentForPackage(id)
      if (intent == null) {
        promise.resolve(false)
        return
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  /** Publishes the playlist and guide (a JSON feed from src/lib/tvGuide.ts) to the Fire TV system guide. Resolves with the channel count. */
  @ReactMethod
  fun syncLiveGuide(feedJson: String, promise: Promise) {
    Thread {
      try {
        promise.resolve(LiveGuideSync.sync(ctx, org.json.JSONArray(feedJson)))
      } catch (e: Exception) {
        promise.reject("E_GUIDE", e)
      }
    }.start()
  }

  private var setup: SetupServer? = null

  /** Starts the phone-setup web server serving `page` and resolves with the address to open (it includes a secret token). Each saved form is sent to JS as an OrbitSetupSaved event. */
  @ReactMethod
  fun startSetupServer(page: String, promise: Promise) {
    try {
      setup?.stop()
      val server = SetupServer(page) { json ->
        ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("OrbitSetupSaved", json)
      }
      setup = server
      promise.resolve(server.start())
    } catch (e: Exception) {
      promise.reject("E_SETUP", e)
    }
  }

  @ReactMethod
  fun stopSetupServer() {
    setup?.stop()
    setup = null
  }

  @Volatile private var link: TcpLink? = null
  @Volatile private var linkId: String? = null
  /** Writes go through one thread, so packets reach the broker in the order JavaScript sent them. */
  private val writer = java.util.concurrent.Executors.newSingleThreadExecutor()

  private fun emit(event: String, id: String, key: String, value: String?) {
    val m = Arguments.createMap()
    m.putString("id", id)
    if (value != null) m.putString(key, value)
    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(event, m)
  }

  /** Opens the one outgoing TCP connection (the MQTT link to Home Assistant's broker). `id` is the caller's name for it: every event carries it, so a late event from an earlier connection can be told apart. Resolves once connected. */
  @ReactMethod
  fun tcpOpen(id: String, host: String, port: Int, promise: Promise) {
    closeLink()
    val l = TcpLink(
      onData = { emit("OrbitTcpData", id, "data", Base64.encodeToString(it, Base64.NO_WRAP)) },
      onClosed = { why -> emit("OrbitTcpClosed", id, "reason", why) },
    )
    link = l
    linkId = id
    Thread {
      try {
        l.open(host, port)
        promise.resolve(null)
      } catch (e: Exception) {
        if (link === l) { link = null; linkId = null }
        promise.reject("E_TCP", e.message ?: "Could not connect to $host:$port")
      }
    }.start()
  }

  /** Sends base64 bytes on the open connection. */
  @ReactMethod
  fun tcpWrite(id: String, base64: String, promise: Promise) {
    val l = link
    if (l == null || linkId != id) { promise.reject("E_TCP", "Not connected"); return }
    writer.execute {
      try {
        l.write(Base64.decode(base64, Base64.NO_WRAP))
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("E_TCP", e.message ?: "Write failed")
      }
    }
  }

  /** Closes the connection `id` once everything written before it has been sent (a goodbye must not be cut off); a stale id (an earlier connection, already replaced) does nothing. */
  @ReactMethod
  fun tcpClose(id: String) {
    writer.execute { if (linkId == id) closeLink() }
  }

  private fun closeLink() {
    link?.close()
    link = null
    linkId = null
  }

  // Required by NativeEventEmitter.
  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Double) {}

  companion object {
    const val NAME = "OrbitLauncher"
  }
}
