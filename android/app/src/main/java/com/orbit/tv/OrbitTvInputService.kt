package com.orbit.tv

import android.media.tv.TvInputService
import android.net.Uri
import android.view.Surface
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import android.media.tv.TvInputManager

/**
 * Plays Orbit's channels inside the Fire TV Live tab (full screen and the mini preview on a focused tile).
 * Fire TV gives the session a Surface and asks it to tune a channel; the stream address was stored on the channel
 * by [LiveGuideSync]. Playback here is separate from Orbit's own player, which has the recording and picture-in-guide logic.
 */
class OrbitTvInputService : TvInputService() {
  override fun onCreateSession(inputId: String): Session = OrbitSession()

  private inner class OrbitSession : Session(this@OrbitTvInputService) {
    private var player: ExoPlayer? = null
    private var surface: Surface? = null
    private var volume = 1f

    override fun onSetSurface(surface: Surface?): Boolean {
      this.surface = surface
      player?.setVideoSurface(surface)
      return true
    }

    override fun onSetStreamVolume(volume: Float) {
      this.volume = volume
      player?.volume = volume
    }

    override fun onSetCaptionEnabled(enabled: Boolean) {}

    override fun onTune(channelUri: Uri): Boolean {
      notifyVideoUnavailable(TvInputManager.VIDEO_UNAVAILABLE_REASON_TUNING)
      val url = LiveGuideSync.streamFor(this@OrbitTvInputService, channelUri)
      if (url == null) {
        notifyVideoUnavailable(TvInputManager.VIDEO_UNAVAILABLE_REASON_UNKNOWN)
        return false
      }
      stop()
      val p = ExoPlayer.Builder(this@OrbitTvInputService).build()
      p.volume = volume
      p.setVideoSurface(surface)
      p.addListener(object : Player.Listener {
        override fun onPlaybackStateChanged(state: Int) {
          if (state == Player.STATE_READY) notifyVideoAvailable()
          else if (state == Player.STATE_BUFFERING) notifyVideoUnavailable(TvInputManager.VIDEO_UNAVAILABLE_REASON_BUFFERING)
        }

        override fun onPlayerError(error: PlaybackException) {
          notifyVideoUnavailable(TvInputManager.VIDEO_UNAVAILABLE_REASON_UNKNOWN)
        }
      })
      p.setMediaItem(MediaItem.fromUri(url))
      p.prepare()
      p.playWhenReady = true
      player = p
      return true
    }

    private fun stop() {
      player?.release()
      player = null
    }

    override fun onRelease() = stop()
  }
}
