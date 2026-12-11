package com.orbit.tv

import android.content.ComponentName
import android.content.ContentProviderOperation
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.media.tv.TvContract
import android.net.Uri
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Publishes Orbit's playlist and guide to the system TV provider, which is what the Fire TV Live tab and On Now
 * row read. Each channel carries its stream address in INTERNAL_PROVIDER_DATA for [OrbitTvInputService] to play.
 * The JS side sends the whole feed (see src/lib/tvGuide.ts); this makes the provider match it.
 */
object LiveGuideSync {
  private val lock = Any()

  fun inputId(ctx: Context): String =
    TvContract.buildInputId(ComponentName(ctx, OrbitTvInputService::class.java))

  /** Returns the number of channels published. */
  fun sync(ctx: Context, feed: JSONArray): Int = synchronized(lock) {
    val resolver = ctx.contentResolver
    val input = inputId(ctx)

    // What the provider already holds for Orbit: our channel id -> provider row id.
    val existing = HashMap<String, Long>()
    resolver.query(
      TvContract.buildChannelsUriForInput(input),
      arrayOf(TvContract.Channels._ID, TvContract.Channels.COLUMN_INTERNAL_PROVIDER_ID), null, null, null,
    )?.use { c ->
      while (c.moveToNext()) c.getString(1)?.let { existing[it] = c.getLong(0) }
    }

    val wanted = HashSet<String>()
    val rowIds = ArrayList<Pair<Long, Int>>() // provider row id, index in the feed
    val newRows = ArrayList<Pair<Long, String>>() // row id, logo address, for channels that have no logo yet
    for (i in 0 until feed.length()) {
      val ch = feed.getJSONObject(i)
      val id = ch.getString("id")
      wanted.add(id)
      val values = ContentValues().apply {
        put(TvContract.Channels.COLUMN_INPUT_ID, input)
        put(TvContract.Channels.COLUMN_TYPE, TvContract.Channels.TYPE_OTHER)
        put(TvContract.Channels.COLUMN_SERVICE_TYPE, TvContract.Channels.SERVICE_TYPE_AUDIO_VIDEO)
        put(TvContract.Channels.COLUMN_DISPLAY_NUMBER, ch.optInt("num", i + 1).toString())
        put(TvContract.Channels.COLUMN_DISPLAY_NAME, ch.optString("name"))
        put(TvContract.Channels.COLUMN_INTERNAL_PROVIDER_ID, id)
        put(TvContract.Channels.COLUMN_INTERNAL_PROVIDER_DATA, ch.getString("url").toByteArray())
        put(TvContract.Channels.COLUMN_SEARCHABLE, 1)
      }
      val known = existing[id]
      val rowId = if (known != null) {
        resolver.update(TvContract.buildChannelUri(known), values, null, null)
        known
      } else {
        val uri = resolver.insert(TvContract.Channels.CONTENT_URI, values) ?: continue
        val row = ContentUris.parseId(uri)
        ch.optString("logo").takeIf { it.isNotEmpty() }?.let { newRows.add(row to it) }
        row
      }
      rowIds.add(rowId to i)
    }

    // Channels that left the playlist (or fell outside the slice) go, and their programmes with them.
    for ((id, row) in existing) if (id !in wanted) resolver.delete(TvContract.buildChannelUri(row), null, null)

    // Programmes: replace each channel's with the feed's, in batches so a large guide isn't one huge transaction.
    var ops = ArrayList<ContentProviderOperation>()
    fun flush() {
      if (ops.isNotEmpty()) {
        try { resolver.applyBatch(TvContract.AUTHORITY, ops) } catch (_: Exception) { /* the next sync retries */ }
        ops = ArrayList()
      }
    }
    for ((row, idx) in rowIds) {
      ops.add(ContentProviderOperation.newDelete(TvContract.buildProgramsUriForChannel(row)).build())
      val progs = feed.getJSONObject(idx).optJSONArray("programmes") ?: continue
      for (p in 0 until progs.length()) {
        val pr = progs.getJSONObject(p)
        val b = ContentProviderOperation.newInsert(TvContract.Programs.CONTENT_URI)
          .withValue(TvContract.Programs.COLUMN_CHANNEL_ID, row)
          .withValue(TvContract.Programs.COLUMN_TITLE, pr.getString("title"))
          .withValue(TvContract.Programs.COLUMN_START_TIME_UTC_MILLIS, pr.getLong("start"))
          .withValue(TvContract.Programs.COLUMN_END_TIME_UTC_MILLIS, pr.getLong("stop"))
        pr.optString("subTitle").takeIf { it.isNotEmpty() }?.let { b.withValue(TvContract.Programs.COLUMN_EPISODE_TITLE, it) }
        pr.optString("desc").takeIf { it.isNotEmpty() }?.let { b.withValue(TvContract.Programs.COLUMN_SHORT_DESCRIPTION, it) }
        if (pr.has("season")) b.withValue(TvContract.Programs.COLUMN_SEASON_DISPLAY_NUMBER, pr.get("season").toString())
        if (pr.has("episode")) b.withValue(TvContract.Programs.COLUMN_EPISODE_DISPLAY_NUMBER, pr.get("episode").toString())
        ops.add(b.build())
        if (ops.size >= 400) flush()
      }
    }
    flush()

    storeLogos(ctx, newRows)
    rowIds.size
  }

  /** Channel logos, fetched only for newly added channels (best effort: a missing logo just shows the name). */
  private fun storeLogos(ctx: Context, logos: List<Pair<Long, String>>) {
    if (logos.isEmpty()) return
    val pool = Executors.newFixedThreadPool(4)
    for ((row, address) in logos) {
      pool.execute {
        try {
          val conn = URL(address).openConnection() as HttpURLConnection
          conn.connectTimeout = 4000
          conn.readTimeout = 4000
          conn.inputStream.use { input ->
            ctx.contentResolver.openOutputStream(TvContract.buildChannelLogoUri(row))?.use { out -> input.copyTo(out) }
          }
        } catch (_: Exception) {
        }
      }
    }
    pool.shutdown()
    pool.awaitTermination(60, TimeUnit.SECONDS)
  }

  /** The stream address stored on a channel, or null if the channel is gone. */
  fun streamFor(ctx: Context, channelUri: Uri): String? =
    ctx.contentResolver.query(channelUri, arrayOf(TvContract.Channels.COLUMN_INTERNAL_PROVIDER_DATA), null, null, null)?.use { c ->
      if (c.moveToFirst()) c.getBlob(0)?.toString(Charsets.UTF_8) else null
    }
}
