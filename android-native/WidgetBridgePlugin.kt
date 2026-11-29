package app.lifeblock.ledger.widget

import android.content.Context
import android.content.Intent
import androidx.glance.appwidget.updateAll
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

@CapacitorPlugin(name = "WidgetBridge")
class WidgetBridgePlugin : Plugin() {

    companion object {
        const val PREFS_NAME = "lifeblock_widget_prefs"
        const val KEY_SNAPSHOT = "widget_snapshot"
        const val KEY_PENDING_ACTIONS = "pending_widget_actions"
    }

    @PluginMethod
    fun updateWidgetSnapshot(call: PluginCall) {
        val snapshotJson = call.getString("snapshotJson") ?: run {
            call.reject("Missing snapshotJson")
            return
        }

        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_SNAPSHOT, snapshotJson).apply()

        CoroutineScope(Dispatchers.Main).launch {
            LifeBlockWidget().updateAll(context)
        }
        call.resolve()
    }

    @PluginMethod
    fun drainPendingActions(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val actionsJson = prefs.getString(KEY_PENDING_ACTIONS, "[]") ?: "[]"
        prefs.edit().putString(KEY_PENDING_ACTIONS, "[]").apply()

        val result = JSObject()
        result.put("actionsJson", actionsJson)
        call.resolve(result)
    }
}
