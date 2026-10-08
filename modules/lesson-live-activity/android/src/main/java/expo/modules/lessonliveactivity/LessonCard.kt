package expo.modules.lessonliveactivity

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** One lesson, or the lunch window. Times are epoch seconds, as sent from JavaScript. */
data class LessonSegment(
  val title: String,
  val room: String,
  val start: Long,
  val end: Long,
  val isLunch: Boolean,
)

/** What is on, what follows, and whether the day is finished, at a given moment. */
data class ResolvedCard(
  val current: LessonSegment?,
  val next: LessonSegment?,
  val dayOver: Boolean,
)

/**
 * Today's card as the app last sent it. Kept on disk so the alarm receiver can
 * rebuild the notification at a lesson boundary with the app not running.
 */
data class LessonCard(
  val dayLabel: String,
  val segments: List<LessonSegment>,
  /** Epoch seconds the card is taken down at, or 0 for no end planned. */
  val dismissAt: Long,
) {
  /**
   * Two segments can cover the same minute — lunch sits inside a long midday
   * block — so `current` is the one that ends soonest, as the app picks it;
   * `next` is the earliest start still to come. Mirrors the iOS card.
   */
  fun resolve(nowSeconds: Long): ResolvedCard {
    val current = segments
      .filter { it.start <= nowSeconds && nowSeconds < it.end }
      .minByOrNull { it.end }
    val next = segments
      .filter { it.start > nowSeconds }
      .minByOrNull { it.start }
    return ResolvedCard(current, next, dayOver = current == null && next == null)
  }

  /**
   * When the card goes: the time it was told, or — so a card nobody ended does
   * not sit there for ever — a few minutes after the day's last segment.
   */
  val removeAt: Long
    get() = if (dismissAt > 0) dismissAt
    else (segments.maxOfOrNull { it.end } ?: 0L) + FINISH_AFTER_SECONDS

  /** The next moment the card has to change, in epoch seconds, if any. */
  fun nextBoundary(nowSeconds: Long): Long? {
    val boundaries = segments.flatMap { listOf(it.start, it.end) } + removeAt
    return boundaries.filter { it > nowSeconds }.minOrNull()
  }

  fun toJson(): String {
    val array = JSONArray()
    for (segment in segments) {
      array.put(
        JSONObject()
          .put("title", segment.title)
          .put("room", segment.room)
          .put("start", segment.start)
          .put("end", segment.end)
          .put("isLunch", segment.isLunch)
      )
    }
    return JSONObject()
      .put("dayLabel", dayLabel)
      .put("dismissAt", dismissAt)
      .put("segments", array)
      .toString()
  }

  companion object {
    private const val PREFS = "lesson_live_activity"
    private const val KEY = "card"
    private const val FINISH_AFTER_SECONDS = 5 * 60L

    fun load(context: Context): LessonCard? {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .getString(KEY, null) ?: return null
      return try {
        val json = JSONObject(raw)
        val array = json.getJSONArray("segments")
        val segments = (0 until array.length()).map {
          val item = array.getJSONObject(it)
          LessonSegment(
            title = item.getString("title"),
            room = item.getString("room"),
            start = item.getLong("start"),
            end = item.getLong("end"),
            isLunch = item.optBoolean("isLunch", false),
          )
        }
        LessonCard(json.getString("dayLabel"), segments, json.optLong("dismissAt", 0))
      } catch (_: Exception) {
        null
      }
    }

    fun save(context: Context, card: LessonCard) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit().putString(KEY, card.toJson()).apply()
    }

    fun clear(context: Context) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit().remove(KEY).apply()
    }
  }
}
