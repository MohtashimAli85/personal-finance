package app.personal_finance.share

import android.app.Activity
import android.content.Intent
import android.webkit.WebView
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.atomic.AtomicReference
import org.json.JSONObject

private const val MAX_CHARS = 5000

@TauriPlugin
class SharePlugin(private val activity: Activity) : Plugin(activity) {

  companion object {
    private val pending = AtomicReference<String?>(null)
  }

  override fun load(webView: WebView) {
    capture(activity.intent)
  }

  override fun onNewIntent(intent: Intent) {
    if (capture(intent)) {
      trigger("shared", JSObject())
    }
  }

  @Command
  fun takeSharedText(invoke: Invoke) {
    val text: Any = pending.getAndSet(null) ?: JSONObject.NULL
    invoke.resolve(JSObject().put("text", text))
  }

  private fun capture(intent: Intent?): Boolean {
    if (intent == null || intent.action != Intent.ACTION_SEND || intent.type != "text/plain") {
      return false
    }
    activity.intent = Intent(Intent.ACTION_MAIN)
    if ((intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
      return false
    }
    val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)
      ?.toString()
      ?.trim()
      ?.take(MAX_CHARS)
      ?.ifEmpty { null }
      ?: return false
    pending.set(text)
    return true
  }
}
