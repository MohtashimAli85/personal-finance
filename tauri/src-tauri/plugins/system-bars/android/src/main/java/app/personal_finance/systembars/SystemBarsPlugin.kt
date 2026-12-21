package app.personal_finance.systembars

import android.app.Activity
import androidx.core.view.WindowInsetsControllerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class SetAppearanceArgs {
  var light: Boolean = false
}

@TauriPlugin
class SystemBarsPlugin(private val activity: Activity) : Plugin(activity) {

  @Command
  fun setAppearance(invoke: Invoke) {
    val args = invoke.parseArgs(SetAppearanceArgs::class.java)
    activity.runOnUiThread {
      val controller = WindowInsetsControllerCompat(activity.window, activity.window.decorView)
      controller.isAppearanceLightStatusBars = args.light
      controller.isAppearanceLightNavigationBars = args.light
      invoke.resolve()
    }
  }
}
