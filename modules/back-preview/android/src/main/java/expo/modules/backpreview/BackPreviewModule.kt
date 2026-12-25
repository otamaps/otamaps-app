package expo.modules.backpreview

import android.os.Build
import android.util.Log
import androidx.activity.OnBackPressedCallback
import com.facebook.react.ReactActivity
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Lets Android show the Home Screen behind the app as a back gesture starts.
 *
 * Android draws that preview only when it knows that the app will not catch
 * the gesture. React Native always catches it and asks JavaScript afterwards,
 * so there is never a preview. Here JavaScript says ahead of time when back
 * would leave the app, and React Native's catcher steps aside until then.
 */
class BackPreviewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BackPreview")

    Function("apiVersion") { 1 }

    AsyncFunction("setLeavesApp") { leaves: Boolean ->
      // Older versions do not run the catcher at all; see `back_preview.xml`.
      if (Build.VERSION.SDK_INT < 36) return@AsyncFunction false
      val activity = appContext.currentActivity as? ReactActivity ?: return@AsyncFunction false
      val catcher = catcherOf(activity) ?: return@AsyncFunction false
      catcher.isEnabled = !leaves
      true
    }.runOnQueue(Queues.MAIN)
  }

  /**
   * React Native keeps it private, with no other way to it. Should an update
   * rename it, back works as before and only the preview is lost.
   */
  private fun catcherOf(activity: ReactActivity): OnBackPressedCallback? =
    try {
      ReactActivity::class.java
        .getDeclaredField("mBackPressedCallback")
        .apply { isAccessible = true }
        .get(activity) as? OnBackPressedCallback
    } catch (error: ReflectiveOperationException) {
      Log.w("BackPreview", "React Native's back callback was not found", error)
      null
    }
}
