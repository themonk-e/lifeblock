package app.lifeblock.ledger.widget

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.ActionParameters
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant

data class WidgetSnapshotData(
    val isActive: Boolean = false,
    val activeCategory: String? = null,
    val activeStartAt: String? = null,
    val nextBlockId: String? = null,
    val nextCategory: String? = null,
    val nextPlannedStartLabel: String? = null,
    val nextPlannedEndLabel: String? = null,
    val todayFocusSeconds: Long = 0,
    val todayWalkSeconds: Long = 0
)

class LifeBlockWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val prefs = context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(WidgetBridgePlugin.KEY_SNAPSHOT, null)
        val data = parseSnapshot(raw)

        provideContent {
            CompactWidgetContent(context, data)
        }
    }

    private fun parseSnapshot(raw: String?): WidgetSnapshotData {
        if (raw.isNullOrBlank()) return WidgetSnapshotData()
        return try {
            val obj = JSONObject(raw)
            WidgetSnapshotData(
                isActive = obj.optBoolean("isActive", false),
                activeCategory = obj.optString("activeCategory").takeIf { it.isNotBlank() && it != "null" },
                activeStartAt = obj.optString("activeStartAt").takeIf { it.isNotBlank() && it != "null" },
                nextBlockId = obj.optString("nextBlockId").takeIf { it.isNotBlank() && it != "null" },
                nextCategory = obj.optString("nextCategory").takeIf { it.isNotBlank() && it != "null" },
                nextPlannedStartLabel = obj.optString("nextPlannedStartLabel").takeIf { it.isNotBlank() && it != "null" },
                nextPlannedEndLabel = obj.optString("nextPlannedEndLabel").takeIf { it.isNotBlank() && it != "null" },
                todayFocusSeconds = obj.optLong("todayFocusSeconds", 0),
                todayWalkSeconds = obj.optLong("todayWalkSeconds", 0)
            )
        } catch (_: Exception) {
            WidgetSnapshotData()
        }
    }
}

@Composable
private fun CompactWidgetContent(context: Context, data: WidgetSnapshotData) {
    val bgCanvas = Color(0xFFF4F0E6)
    val ink = Color(0xFF171717)
    val primary = Color(0xFF315BFF)
    val focusBg = Color(0xFFB8E5C5)
    val walkBg = Color(0xFFFFD35B)

    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra("route", "today")
    } ?: Intent()

    val displayCategory = if (data.isActive) data.activeCategory ?: "FOCUS" else data.nextCategory ?: "FOCUS"
    val categoryColor = if (displayCategory == "WALK") walkBg else focusBg

    val elapsedText = if (data.isActive && data.activeStartAt != null) {
        try {
            val secs = Duration.between(Instant.parse(data.activeStartAt), Instant.now()).seconds.coerceAtLeast(0)
            String.format("%02d:%02d", secs / 60, secs % 60)
        } catch (_: Exception) {
            "00:00"
        }
    } else {
        val start = data.nextPlannedStartLabel ?: "10:30 AM"
        val end = data.nextPlannedEndLabel ?: "10:45 AM"
        "$start - $end"
    }

    val focusMin = data.todayFocusSeconds / 60
    val walkMin = data.todayWalkSeconds / 60

    Box(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(ink)
            .padding(2.dp)
            .clickable(actionStartActivity(launchIntent))
    ) {
        Column(
            modifier = GlanceModifier
                .fillMaxSize()
                .background(bgCanvas)
                .padding(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "LIFEBLOCK",
                    style = TextStyle(color = ColorProvider(ink), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                )
                Spacer(modifier = GlanceModifier.defaultWeight())
                Box(
                    modifier = GlanceModifier
                        .background(categoryColor)
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = displayCategory,
                        style = TextStyle(color = ColorProvider(ink), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    )
                }
            }

            Spacer(modifier = GlanceModifier.height(6.dp))

            Text(
                text = elapsedText,
                style = TextStyle(
                    color = ColorProvider(ink),
                    fontSize = if (data.isActive) 22.sp else 14.sp,
                    fontWeight = FontWeight.Bold
                )
            )

            Spacer(modifier = GlanceModifier.height(8.dp))

            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "F: ${focusMin}m  W: ${walkMin}m",
                    style = TextStyle(color = ColorProvider(ink), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                )
                Spacer(modifier = GlanceModifier.defaultWeight())

                if (data.isActive) {
                    Box(
                        modifier = GlanceModifier
                            .background(focusBg)
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                            .clickable(actionRunCallback<CompleteActionCallback>())
                    ) {
                        Text(
                            text = "COMPLETE",
                            style = TextStyle(color = ColorProvider(ink), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        )
                    }
                } else {
                    Box(
                        modifier = GlanceModifier
                            .background(primary)
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                            .clickable(actionRunCallback<StartActionCallback>())
                    ) {
                        Text(
                            text = "START",
                            style = TextStyle(color = ColorProvider(Color.White), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        )
                    }
                }
            }
        }
    }
}

class StartActionCallback : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val prefs = context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(WidgetBridgePlugin.KEY_SNAPSHOT, "{}") ?: "{}"
        val snapshot = JSONObject(raw)
        if (snapshot.optBoolean("isActive", false)) return

        val nowUtc = Instant.now().toString()
        val category = snapshot.optString("nextCategory", "FOCUS").ifBlank { "FOCUS" }
        val blockId = snapshot.optString("nextBlockId").takeIf { it.isNotBlank() && it != "null" }

        snapshot.put("isActive", true)
        snapshot.put("activeCategory", category)
        snapshot.put("activeStartAt", nowUtc)

        val queue = JSONArray(prefs.getString(WidgetBridgePlugin.KEY_PENDING_ACTIONS, "[]") ?: "[]")
        queue.put(JSONObject().apply {
            put("action", "START")
            put("timestampUtc", nowUtc)
            put("blockId", blockId)
            put("category", category)
        })

        prefs.edit()
            .putString(WidgetBridgePlugin.KEY_SNAPSHOT, snapshot.toString())
            .putString(WidgetBridgePlugin.KEY_PENDING_ACTIONS, queue.toString())
            .apply()

        LifeBlockWidget().updateAll(context)
    }
}

class CompleteActionCallback : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val prefs = context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(WidgetBridgePlugin.KEY_SNAPSHOT, "{}") ?: "{}"
        val snapshot = JSONObject(raw)
        if (!snapshot.optBoolean("isActive", false)) return

        val nowUtc = Instant.now().toString()
        val category = snapshot.optString("activeCategory", "FOCUS").ifBlank { "FOCUS" }
        val startStr = snapshot.optString("activeStartAt")
        val elapsedSecs = try {
            Duration.between(Instant.parse(startStr), Instant.now()).seconds.coerceAtLeast(0)
        } catch (_: Exception) { 0L }

        if (category == "WALK") {
            snapshot.put("todayWalkSeconds", snapshot.optLong("todayWalkSeconds", 0) + elapsedSecs)
        } else {
            snapshot.put("todayFocusSeconds", snapshot.optLong("todayFocusSeconds", 0) + elapsedSecs)
        }

        snapshot.put("isActive", false)
        snapshot.put("activeCategory", JSONObject.NULL)
        snapshot.put("activeStartAt", JSONObject.NULL)

        val queue = JSONArray(prefs.getString(WidgetBridgePlugin.KEY_PENDING_ACTIONS, "[]") ?: "[]")
        queue.put(JSONObject().apply {
            put("action", "COMPLETE")
            put("timestampUtc", nowUtc)
            put("blockId", JSONObject.NULL)
            put("category", category)
        })

        prefs.edit()
            .putString(WidgetBridgePlugin.KEY_SNAPSHOT, snapshot.toString())
            .putString(WidgetBridgePlugin.KEY_PENDING_ACTIONS, queue.toString())
            .apply()

        LifeBlockWidget().updateAll(context)
    }
}

class LifeBlockWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = LifeBlockWidget()
}
