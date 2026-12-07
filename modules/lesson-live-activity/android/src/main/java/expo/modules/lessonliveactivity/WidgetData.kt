package expo.modules.lessonliveactivity

import android.content.Context
import org.json.JSONObject

/**
 * What the Home Screen widgets draw from: the JSON `lib/widgetData.ts` builds,
 * as the app last wrote it. Mirrors `WidgetData` in `lib/widgetDataCore.ts`, and
 * every part of it may be missing — a widget reads data from a newer app, and
 * the reverse. Times are epoch seconds.
 */
data class WidgetData(
  val day: Day?,
  val lunch: Lunch?,
  val menu: Menu?,
  val queue: Queue?,
) {
  data class Segment(
    val title: String,
    val room: String,
    val start: Long,
    val end: Long,
    val isLunch: Boolean,
  )

  data class Day(val dayISO: String, val label: String, val segments: List<Segment>)

  data class Lunch(val dayISO: String, val start: Long, val end: Long, val shift: Int?)

  data class Menu(val dayISO: String, val meals: List<String>)

  data class Queue(
    val level: Int?,
    val label: String,
    val color: String,
    val checkedAt: Long,
    val open: Boolean,
  ) {
    /** Until when the reading may be shown. Matches `QUEUE_FRESH_SECONDS`. */
    val freshUntil: Long get() = checkedAt + QUEUE_FRESH_SECONDS
  }

  companion object {
    private const val PREFS = "otamaps_home_widgets"
    private const val KEY = "homeWidgetData"
    const val QUEUE_FRESH_SECONDS = 20L * 60

    fun save(context: Context, json: String) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      if (json.isEmpty()) prefs.remove(KEY) else prefs.putString(KEY, json)
      prefs.apply()
    }

    fun load(context: Context): WidgetData? {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .getString(KEY, null) ?: return null
      return try {
        parse(JSONObject(raw))
      } catch (_: Exception) {
        // A malformed write shows as "open the app", which is what fixes it.
        null
      }
    }

    private fun parse(root: JSONObject): WidgetData {
      val day = root.optJSONObject("day")?.let { d ->
        val list = d.optJSONArray("segments")
        val segments = (0 until (list?.length() ?: 0)).mapNotNull { i ->
          list?.optJSONObject(i)?.let {
            Segment(
              title = it.optString("title"),
              room = it.optString("room"),
              start = it.optLong("start"),
              end = it.optLong("end"),
              isLunch = it.optBoolean("isLunch", false),
            )
          }
        }
        Day(d.optString("dayISO"), d.optString("label"), segments)
      }
      val lunch = root.optJSONObject("lunch")?.let {
        Lunch(
          dayISO = it.optString("dayISO"),
          start = it.optLong("start"),
          end = it.optLong("end"),
          shift = if (it.isNull("shift")) null else it.optInt("shift"),
        )
      }
      val menu = root.optJSONObject("menu")?.let { m ->
        val list = m.optJSONArray("meals")
        Menu(
          m.optString("dayISO"),
          (0 until (list?.length() ?: 0)).map { list!!.optString(it) }.filter { it.isNotBlank() },
        )
      }
      val queue = root.optJSONObject("queue")?.let {
        Queue(
          level = if (it.isNull("level")) null else it.optInt("level"),
          label = it.optString("label"),
          color = it.optString("color"),
          checkedAt = it.optLong("checkedAt"),
          open = it.optBoolean("open", false),
        )
      }
      return WidgetData(day, lunch, menu, queue)
    }
  }
}
