package com.orbit.tv

import android.app.Activity
import android.os.Bundle

/**
 * Fire TV's Live TV settings (Sync Sources) opens this when it wants Orbit's channels. Orbit publishes them itself
 * from the app (see LiveGuideSync), so there is nothing to set up here: report success and close.
 */
class LiveSetupActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setResult(RESULT_OK)
    finish()
  }
}
