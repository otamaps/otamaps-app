package expo.modules.lessonliveactivity

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle

/** Today's timetable. Drawn by [HomeWidgets]. */
class TimetableWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    HomeWidgets.updateAll(context.applicationContext)
  }

  // Resizing changes how many lessons fit.
  override fun onAppWidgetOptionsChanged(
    context: Context,
    manager: AppWidgetManager,
    id: Int,
    options: Bundle,
  ) {
    HomeWidgets.updateTimetable(context.applicationContext, manager, id)
  }
}

/** Lunch shift, canteen queue and menu. Drawn by [HomeWidgets]. */
class LunchWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    HomeWidgets.updateAll(context.applicationContext)
  }
}

/** The alarm [HomeWidgets] sets for the next moment a widget has to change. */
class HomeWidgetTickReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    HomeWidgets.updateAll(context.applicationContext)
  }
}
