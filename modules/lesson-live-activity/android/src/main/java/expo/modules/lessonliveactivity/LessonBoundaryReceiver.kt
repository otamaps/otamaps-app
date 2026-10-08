package expo.modules.lessonliveactivity

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Fires at each lesson boundary and rebuilds the card for the new moment. Runs
 * without the app: everything it needs is in the stored card.
 */
class LessonBoundaryReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    LessonCardNotifier.render(context.applicationContext)
  }
}
