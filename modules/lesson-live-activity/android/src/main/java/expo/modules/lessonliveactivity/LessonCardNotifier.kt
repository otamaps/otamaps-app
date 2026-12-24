package expo.modules.lessonliveactivity

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.text.format.DateFormat
import java.util.Date

/**
 * Posts and maintains the lesson card as an ongoing notification. On Android 16
 * it asks to be promoted to a Live Update — a chip in the status bar and a place
 * at the top of the lock screen, with the day drawn as a segmented bar. Older
 * versions get the same notification without the promotion.
 *
 * Android has no way to hand the system a whole day and let it move on by
 * itself, so an alarm is set for the next lesson boundary; it rebuilds the
 * notification, sets the next alarm, and so on through the day.
 */
object LessonCardNotifier {
  private const val EXTRA_REQUEST_PROMOTED_ONGOING = "android.requestPromotedOngoing"
  private const val CHANNEL_ID = "lesson_card"
  private const val NOTIFICATION_ID = 7101
  private const val ALARM_REQUEST_CODE = 7102
  private const val ACCENT = 0xFF3478F5.toInt()
  private const val LUNCH = 0xFFF59E0B.toInt()
  private const val FREE = 0xFF9AA3B2.toInt()

  fun isAvailable(context: Context): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return false
    return manager.areNotificationsEnabled()
  }

  /**
   * Whether alarms can fire on the minute. Android 12 and earlier always can;
   * after that the user has to allow it for the app, in the system's
   * "Alarms & reminders" settings.
   */
  fun canScheduleExactAlarms(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 31) return true
    return context.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() ?: false
  }

  fun isActive(context: Context): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return false
    return manager.activeNotifications.any { it.id == NOTIFICATION_ID }
  }

  /** Takes the card down and stops the alarm. */
  fun cancel(context: Context) {
    cancelAlarm(context)
    context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
    LessonCard.clear(context)
  }

  /**
   * Builds the notification for the stored card at this moment and sets the
   * alarm for the next boundary. Takes the card down once its end time passes
   * or there is nothing stored.
   */
  fun render(context: Context, nowMillis: Long = System.currentTimeMillis()) {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    val card = LessonCard.load(context)
    val nowSeconds = nowMillis / 1000
    if (card == null || nowSeconds >= card.removeAt) {
      cancel(context)
      return
    }

    ensureChannel(manager)
    manager.notify(NOTIFICATION_ID, build(context, card, nowSeconds))

    val boundary = card.nextBoundary(nowSeconds)
    if (boundary == null) cancelAlarm(context) else scheduleAlarm(context, boundary)
  }

  private fun ensureChannel(manager: NotificationManager) {
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    // Low importance: the card is always there and must never make a sound.
    val channel = NotificationChannel(CHANNEL_ID, "Meneillään oleva tunti", NotificationManager.IMPORTANCE_LOW)
    channel.description = "Näyttää meneillään olevan tunnin ja seuraavan tunnin tai lounaan."
    channel.setShowBadge(false)
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    manager.createNotificationChannel(channel)
  }

  private fun build(context: Context, card: LessonCard, nowSeconds: Long): Notification {
    val resolved = card.resolve(nowSeconds)
    val builder = Notification.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_lesson_card)
      .setColor(ACCENT)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setCategory(Notification.CATEGORY_STATUS)
      .setVisibility(Notification.VISIBILITY_PUBLIC)

    openAppIntent(context)?.let { builder.setContentIntent(it) }

    // The same three cases as the iOS card, and the same words.
    val current = resolved.current
    val next = resolved.next
    val countdownTo: Long?
    val caption: String?
    when {
      next != null && next.isLunch -> {
        // Lunch is what comes next, so that is what to count down to — even
        // when the lesson running now, or a longer block with lunch inside it,
        // ends later.
        countdownTo = next.start
        caption = "lounaaseen"
      }
      current != null -> {
        // During lunch this is the lunch time left.
        countdownTo = current.end
        caption = "jäljellä"
      }
      next != null -> {
        countdownTo = next.start
        caption = "alkuun"
      }
      else -> {
        countdownTo = null
        caption = null
      }
    }

    builder.setContentTitle(
      when {
        current != null -> labelWithRoom(current)
        resolved.dayOver -> "Koulupäivä päättyi"
        else -> "Ei tuntia nyt"
      }
    )
    if (next != null) {
      builder.setContentText("Seuraavaksi ${labelWithRoom(next, parenthesised = true)} · ${clock(context, next.start)}")
    }

    if (countdownTo != null) {
      // The system ticks this by itself, so the countdown stays right between
      // alarms and while the app is not running.
      builder.setWhen(countdownTo * 1000)
        .setShowWhen(true)
        .setUsesChronometer(true)
        .setChronometerCountDown(true)
      builder.setSubText(caption)
    }

    // Belt and braces: the system takes the card down at the end time even if
    // the alarm that would is late.
    builder.setTimeoutAfter(((card.removeAt - nowSeconds) * 1000).coerceAtLeast(1))

    if (Build.VERSION.SDK_INT >= 36) {
      // What `setRequestPromotedOngoing` sets, written out because that method
      // arrived after the SDK this builds against; the system reads the extra.
      builder.addExtras(Bundle().apply { putBoolean(EXTRA_REQUEST_PROMOTED_ONGOING, true) })
      segmentedBar(card, nowSeconds)?.let { builder.setStyle(it) }
    }

    return builder.build()
  }

  private fun labelWithRoom(segment: LessonSegment, parenthesised: Boolean = false): String = when {
    segment.room.isEmpty() -> segment.title
    // The app sends "2313 · Kemia"; what is next has space for the number only.
    parenthesised -> "${segment.title} (${segment.room.substringBefore(" · ")})"
    else -> "${segment.title} · ${segment.room}"
  }

  private fun clock(context: Context, epochSeconds: Long): String =
    DateFormat.getTimeFormat(context).format(Date(epochSeconds * 1000))

  /**
   * The day as a segmented bar: lessons in blue, lunch in amber, the gaps
   * between in grey. The tracker sits at the start of the current segment, so
   * it is right whenever the card was last rebuilt rather than creeping out of
   * date between alarms.
   */
  private fun segmentedBar(card: LessonCard, nowSeconds: Long): Notification.ProgressStyle? {
    if (Build.VERSION.SDK_INT < 36 || card.segments.isEmpty()) return null

    val edges = card.segments.flatMap { listOf(it.start, it.end) }.distinct().sorted()
    if (edges.size < 2) return null
    val origin = edges.first()
    // Whole minutes; two edges that round to the same minute make no segment.
    fun minutes(at: Long) = ((at - origin + 30) / 60).toInt()

    val style = Notification.ProgressStyle()
    var drawn = 0
    var progress = 0
    for (i in 0 until edges.size - 1) {
      val from = minutes(edges[i])
      val to = minutes(edges[i + 1])
      val length = to - from
      if (length <= 0) continue
      val covering = card.segments.filter { it.start <= edges[i] && edges[i + 1] <= it.end }
      val color = when {
        covering.any { it.isLunch } -> LUNCH
        covering.isNotEmpty() -> ACCENT
        else -> FREE
      }
      style.addProgressSegment(Notification.ProgressStyle.Segment(length).setColor(color))
      if (edges[i] <= nowSeconds) progress = drawn
      drawn += length
    }
    if (drawn == 0) return null
    style.setProgress(progress.coerceIn(0, drawn))
    return style
  }

  private fun openAppIntent(context: Context): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    return PendingIntent.getActivity(
      context,
      0,
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun alarmIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      ALARM_REQUEST_CODE,
      Intent(context, LessonBoundaryReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

  private fun cancelAlarm(context: Context) {
    context.getSystemService(AlarmManager::class.java)?.cancel(alarmIntent(context))
  }

  /**
   * On the minute when the user has allowed exact alarms; otherwise as close as
   * the system will, which can be several minutes in Doze. The card's countdown
   * is the system's own and is right either way — only the lesson names lag.
   */
  private fun scheduleAlarm(context: Context, boundarySeconds: Long) {
    val alarms = context.getSystemService(AlarmManager::class.java) ?: return
    // A second past, so that when it fires the boundary is behind us.
    val at = boundarySeconds * 1000 + 1000
    val pending = alarmIntent(context)
    try {
      if (canScheduleExactAlarms(context)) {
        alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      } else {
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      }
    } catch (_: SecurityException) {
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }
  }
}
