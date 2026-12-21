package app.personal_finance.sms

import android.Manifest
import android.app.Activity
import android.provider.Telephony
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

private const val SMS_ALIAS = "sms"

@InvokeArg
class ReadInboxArgs {
  var sinceMs: Long = 0
}

@TauriPlugin(
  permissions = [
    Permission(strings = [Manifest.permission.READ_SMS], alias = SMS_ALIAS)
  ]
)
class SmsPlugin(private val activity: Activity) : Plugin(activity) {

  @Command
  override fun requestPermissions(invoke: Invoke) {
    requestPermissionForAlias(SMS_ALIAS, invoke, "checkPermissions")
  }

  @Command
  fun readInbox(invoke: Invoke) {
    if (getPermissionState(SMS_ALIAS) != PermissionState.GRANTED) {
      invoke.reject("SMS permission not granted")
      return
    }
    val args = invoke.parseArgs(ReadInboxArgs::class.java)
    val messages = JSArray()
    activity.contentResolver.query(
      Telephony.Sms.Inbox.CONTENT_URI,
      arrayOf("_id", "address", "body", "date"),
      "date >= ?",
      arrayOf(args.sinceMs.toString()),
      "date DESC"
    )?.use { cursor ->
      while (cursor.moveToNext()) {
        messages.put(
          JSObject()
            .put("id", cursor.getString(0))
            .put("address", cursor.getString(1) ?: "")
            .put("body", cursor.getString(2) ?: "")
            .put("date", cursor.getLong(3))
        )
      }
    }
    invoke.resolve(JSObject().put("messages", messages))
  }
}
