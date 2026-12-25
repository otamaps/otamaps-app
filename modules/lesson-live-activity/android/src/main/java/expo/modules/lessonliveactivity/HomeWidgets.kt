package expo.modules.lessonliveactivity

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Draws the timetable and lunch widgets from the stored [WidgetData], and keeps
 * them moving through the day without the app: an alarm at the next lesson
 * boundary, lunch boundary or queue expiry redraws them and sets the next one.
 * See [setAlarm] for how close to the moment that is.
 */
object HomeWidgets {
  private const val ALARM_REQUEST_CODE = 7201
  /** The shortest window Android 12 and later reliably keep to. */
  private const val ALARM_WINDOW_MS = 10L * 60 * 1000

  /** Redraws every placed widget of both kinds and sets the next alarm. */
  fun updateAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    val data = WidgetData.load(context)
    val now = System.currentTimeMillis() / 1000
    for (id in manager.getAppWidgetIds(ComponentName(context, TimetableWidgetProvider::class.java))) {
      manager.updateAppWidget(id, timetable(context, data, now, manager.getAppWidgetOptions(id)))
    }
    for (id in manager.getAppWidgetIds(ComponentName(context, LunchWidgetProvider::class.java))) {
      manager.updateAppWidget(id, lunch(context, data, now))
    }
    scheduleNext(context, data, now)
  }

  fun updateTimetable(context: Context, manager: AppWidgetManager, id: Int) {
    val now = System.currentTimeMillis() / 1000
    manager.updateAppWidget(
      id, timetable(context, WidgetData.load(context), now, manager.getAppWidgetOptions(id)))
  }

  // ── Formatting ─────────────────────────────────────────────────────────────

  /** "8.15", as Finnish writes times. */
  private fun clock(seconds: Long): String =
    SimpleDateFormat("H.mm", Locale("fi", "FI")).format(Date(seconds * 1000))

  private fun iso(date: Date): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date)

  private fun todayISO(): String = iso(Date())

  /** "Tänään", "Huomenna", or the weekday, for the day `dayISO` names. */
  private fun relativeDay(dayISO: String): String {
    if (dayISO == todayISO()) return "Tänään"
    val tomorrow = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, 1) }.time
    if (dayISO == iso(tomorrow)) return "Huomenna"
    val date = try {
      SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(dayISO)
    } catch (_: Exception) {
      null
    } ?: return ""
    return SimpleDateFormat("EEEE", Locale("fi", "FI")).format(date)
      .replaceFirstChar { it.titlecase(Locale("fi", "FI")) }
  }

  /** Today or later — a day the widget can still show. */
  private fun isCurrentOrFuture(dayISO: String): Boolean = dayISO >= todayISO()

  private fun openApp(context: Context): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    return PendingIntent.getActivity(
      context, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  // ── Timetable ──────────────────────────────────────────────────────────────

  private fun timetable(context: Context, data: WidgetData?, now: Long, options: Bundle?): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.otamaps_widget_timetable)
    openApp(context)?.let { views.setOnClickPendingIntent(R.id.widget_root, it) }
    views.removeAllViews(R.id.widget_rows)

    val day = data?.day?.takeIf { isCurrentOrFuture(it.dayISO) }
    fun message(title: String, detail: String) {
      views.setTextViewText(R.id.widget_header, title)
      views.setTextViewText(R.id.widget_message, detail)
      views.setViewVisibility(R.id.widget_message, View.VISIBLE)
      views.setViewVisibility(R.id.widget_more, View.GONE)
    }

    when {
      day == null -> message("Lukujärjestys", "Avaa OtaMaps päivittääksesi.")
      day.segments.isEmpty() -> message(relativeDay(day.dayISO), "Ei tunteja.")
      day.segments.all { it.end <= now } ->
        message("Koulupäivä päättyi", "Avaa OtaMaps nähdäksesi seuraavan päivän.")
      else -> {
        views.setTextViewText(R.id.widget_header, relativeDay(day.dayISO))
        views.setViewVisibility(R.id.widget_message, View.GONE)

        // As many rows as the widget's height holds: about 28dp each under a
        // header of about 40dp. The launcher reports the size it gave.
        val height = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) ?: 0
        val capacity = if (height > 0) ((height - 40) / 28).coerceIn(2, 10) else 4

        // From the first lesson not yet over, so a small widget shows what is
        // left of the day rather than the morning that has gone.
        val firstOpen = day.segments.indexOfFirst { it.end > now }.coerceAtLeast(0)
        val start = maxOf(0, minOf(firstOpen, day.segments.size - capacity))
        val shown = day.segments.subList(start, minOf(day.segments.size, start + capacity))
        for (segment in shown) views.addView(R.id.widget_rows, row(context, segment, now))

        val more = day.segments.size - (start + shown.size)
        if (more > 0) {
          views.setTextViewText(R.id.widget_more, "+$more muuta")
          views.setViewVisibility(R.id.widget_more, View.VISIBLE)
        } else {
          views.setViewVisibility(R.id.widget_more, View.GONE)
        }
      }
    }
    return views
  }

  /**
   * One row. The look of each state is its own layout, with its colours as
   * resources, so the launcher resolves them for light or dark itself; colours
   * set from code here would be fixed at whatever the phone was when drawn.
   */
  private fun row(context: Context, segment: WidgetData.Segment, now: Long): RemoteViews {
    val layout = when {
      segment.start <= now && now < segment.end -> R.layout.otamaps_widget_row_current
      segment.end <= now -> R.layout.otamaps_widget_row_past
      segment.isLunch -> R.layout.otamaps_widget_row_lunch
      else -> R.layout.otamaps_widget_row
    }
    return RemoteViews(context.packageName, layout).apply {
      setTextViewText(R.id.row_time, clock(segment.start))
      setTextViewText(R.id.row_title, segment.title)
      setTextViewText(R.id.row_room, segment.room)
      setViewVisibility(R.id.row_room, if (segment.room.isEmpty()) View.GONE else View.VISIBLE)
    }
  }

  // ── Lunch ──────────────────────────────────────────────────────────────────

  private fun lunch(context: Context, data: WidgetData?, now: Long): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.otamaps_widget_lunch)
    openApp(context)?.let { views.setOnClickPendingIntent(R.id.widget_root, it) }

    val lunch = data?.lunch?.takeIf { isCurrentOrFuture(it.dayISO) }
    // Named only when it is not today's: after school the app moves on to the
    // next school day.
    val dayLabel = lunch?.let { relativeDay(it.dayISO) }?.takeIf { it != "Tänään" }
    views.setTextViewText(R.id.lunch_header, if (dayLabel != null) "Lounas · $dayLabel" else "Lounas")

    if (lunch != null) {
      views.setTextViewText(R.id.lunch_time, "${clock(lunch.start)}–${clock(lunch.end)}")
      views.setViewVisibility(R.id.lunch_time, View.VISIBLE)
      val shift = lunch.shift?.let { "$it. vuoro" }
      views.setTextViewText(R.id.lunch_shift, shift ?: "")
      views.setViewVisibility(R.id.lunch_shift, if (shift == null) View.GONE else View.VISIBLE)
    } else {
      views.setViewVisibility(R.id.lunch_time, View.GONE)
      views.setViewVisibility(R.id.lunch_shift, View.GONE)
    }

    // Only a recent reading taken while reporting was open means anything.
    val queue = data?.queue?.takeIf { it.open && now < it.freshUntil }
    if (queue != null) {
      views.setTextViewText(R.id.lunch_queue, "Jono: ${queue.label}")
      val color = try {
        Color.parseColor(queue.color)
      } catch (_: Exception) {
        Color.GRAY
      }
      views.setInt(R.id.lunch_queue_dot, "setColorFilter", color)
      views.setViewVisibility(R.id.lunch_queue_row, View.VISIBLE)
    } else {
      views.setViewVisibility(R.id.lunch_queue_row, View.GONE)
    }

    // The menu of the same day as the lunch shown, or else today's.
    val menuDay = lunch?.dayISO ?: todayISO()
    val meals = data?.menu?.takeIf { it.dayISO == menuDay }?.meals.orEmpty()
    val menuText = when {
      meals.isNotEmpty() -> meals.joinToString("\n")
      lunch == null -> "Avaa OtaMaps päivittääksesi."
      else -> ""
    }
    views.setTextViewText(R.id.lunch_menu, menuText)
    views.setViewVisibility(R.id.lunch_menu, if (menuText.isEmpty()) View.GONE else View.VISIBLE)
    return views
  }

  // ── Alarm ──────────────────────────────────────────────────────────────────

  private fun alarmIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      ALARM_REQUEST_CODE,
      Intent(context, HomeWidgetTickReceiver::class.java),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

  /**
   * The next moment a widget has to change: a lesson or lunch boundary, the
   * queue reading going out of date, or midnight, when "today" moves on.
   */
  private fun scheduleNext(context: Context, data: WidgetData?, now: Long) {
    val alarms = context.getSystemService(AlarmManager::class.java) ?: return
    val manager = AppWidgetManager.getInstance(context)
    val placed = manager.getAppWidgetIds(ComponentName(context, TimetableWidgetProvider::class.java)).size +
      manager.getAppWidgetIds(ComponentName(context, LunchWidgetProvider::class.java)).size
    if (placed == 0 || data == null) {
      alarms.cancel(alarmIntent(context))
      return
    }

    val midnight = Calendar.getInstance().apply {
      add(Calendar.DAY_OF_YEAR, 1)
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 5)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis / 1000

    val moments = buildList {
      data.day?.segments?.forEach { add(it.start); add(it.end) }
      data.lunch?.let { add(it.start); add(it.end) }
      data.queue?.let { add(it.freshUntil) }
      add(midnight)
    }
    val next = moments.filter { it > now }.minOrNull() ?: return
    setAlarm(context, alarms, next)
  }

  /**
   * On the minute when the user has allowed exact alarms, which the lesson card
   * asks for; otherwise within ten minutes. A plain `set` is not enough: since
   * Android 12 it may come up to an hour late, and the widget would go on
   * marking a lesson that is over.
   *
   * RTC rather than RTC_WAKEUP, unlike the card's alarm: nobody sees a widget on
   * a sleeping phone, and an alarm that came due meanwhile fires when it wakes.
   */
  private fun setAlarm(context: Context, alarms: AlarmManager, boundarySeconds: Long) {
    // A second past, so that when it fires the boundary is behind us.
    val at = boundarySeconds * 1000 + 1000
    val pending = alarmIntent(context)
    try {
      if (LessonCardNotifier.canScheduleExactAlarms(context)) {
        alarms.setExact(AlarmManager.RTC, at, pending)
        return
      }
    } catch (_: SecurityException) {
      // The permission was taken away between the check and the call.
    }
    alarms.setWindow(AlarmManager.RTC, at, ALARM_WINDOW_MS, pending)
  }
}
