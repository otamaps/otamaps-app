package expo.modules.lessonliveactivity

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** The JS-facing payload. Mirrors `LessonActivitySnapshot` in `index.ts`. */
class LessonSegmentInput : Record {
  @Field val title: String = ""
  @Field val room: String = ""
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val isLunch: Boolean? = null
}

class LessonActivityInput : Record {
  @Field val dayLabel: String = ""
  @Field val currentTitle: String = ""
  @Field val currentRoom: String = ""
  @Field val currentEndsAt: Double? = null
  @Field val currentStartsAt: Double? = null
  @Field val nextTitle: String = ""
  @Field val nextRoom: String = ""
  @Field val nextStartsAt: Double? = null
  /** The whole day, so the card can move on between updates. */
  @Field val segments: List<LessonSegmentInput> = emptyList()
  /** Unused here: the system draws a notification in the phone's own appearance. */
  @Field val isDark: Boolean? = null
}

class LessonLiveActivityModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LessonLiveActivity")

    // 3 can end with a delay and can say whether a card is showing, as on iOS.
    // 4 adds the exact-alarm functions below, which only Android has. 5 adds
    // `setWidgetData` (iOS has it at 4).
    Function("apiVersion") { 5 }

    // Hands the Home Screen widgets their data — JSON the app has already built
    // — or clears it, given an empty string, and redraws them.
    Function("setWidgetData") { json: String ->
      WidgetData.save(context, json)
      HomeWidgets.updateAll(context.applicationContext)
    }

    // Whether the card can change on the minute a lesson starts or ends.
    // Without the permission it still changes, a couple of minutes late.
    Function("canScheduleExactAlarms") { LessonCardNotifier.canScheduleExactAlarms(context) }

    // Opens the system page where the user allows exact alarms for the app.
    Function("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT >= 31) {
        val intent = Intent(
          Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
          Uri.parse("package:${context.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
      }
    }

    Function("isActive") { LessonCardNotifier.isActive(context) }

    // Whether notifications are on for the app. The user can turn them off at
    // any time, so this is worth re-checking rather than caching.
    Function("isAvailable") { LessonCardNotifier.isAvailable(context) }

    // Starts today's card, or replaces the one already showing.
    AsyncFunction("start") { input: LessonActivityInput ->
      if (!LessonCardNotifier.isAvailable(context)) return@AsyncFunction false
      val card = LessonCard(
        dayLabel = input.dayLabel,
        segments = segmentsOf(input),
        dismissAt = 0,
      )
      if (card.segments.isEmpty()) return@AsyncFunction false
      LessonCard.save(context, card)
      LessonCardNotifier.render(context)
      true
    }

    // Takes the card down: at once, or — given `dismissAt`, in seconds since
    // 1970 — leaves it showing until then. It keeps changing at lesson
    // boundaries meanwhile, so it reads "Koulupäivä päättyi" after the last one.
    AsyncFunction("end") { dismissAt: Double? ->
      val card = LessonCard.load(context)
      if (dismissAt == null || card == null) {
        LessonCardNotifier.cancel(context)
      } else {
        LessonCard.save(context, card.copy(dismissAt = dismissAt.toLong()))
        LessonCardNotifier.render(context)
      }
    }
  }

  /**
   * The day's segments, or — from an app that did not send them — the current
   * and next lesson, so the card still shows something.
   */
  private fun segmentsOf(input: LessonActivityInput): List<LessonSegment> {
    if (input.segments.isNotEmpty()) {
      return input.segments.map {
        LessonSegment(it.title, it.room, it.start.toLong(), it.end.toLong(), it.isLunch == true)
      }
    }
    val result = mutableListOf<LessonSegment>()
    val currentEnd = input.currentEndsAt
    if (input.currentTitle.isNotEmpty() && currentEnd != null) {
      result += LessonSegment(
        input.currentTitle,
        input.currentRoom,
        (input.currentStartsAt ?: currentEnd).toLong(),
        currentEnd.toLong(),
        false,
      )
    }
    val nextStart = input.nextStartsAt
    if (input.nextTitle.isNotEmpty() && nextStart != null) {
      result += LessonSegment(input.nextTitle, input.nextRoom, nextStart.toLong(), nextStart.toLong(), false)
    }
    return result
  }
}
