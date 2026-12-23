package com.personal_finance.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // A restored activity gets its first intent again, so an old share would replay.
    if (savedInstanceState != null) intent = Intent(Intent.ACTION_MAIN)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onNewIntent(intent: Intent) {
    // Set first: a share plugin that isn't loaded yet reads it from here later.
    setIntent(intent)
    super.onNewIntent(intent)
  }
}
