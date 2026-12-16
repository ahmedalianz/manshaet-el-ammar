package expo.modules.playappupdates

import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** No automatic installation: completion is explicitly requested by the resident. */
class PlayAppUpdatesModule : Module() {
  private var cachedManager: AppUpdateManager? = null
  private fun manager(): AppUpdateManager {
    return cachedManager ?: AppUpdateManagerFactory.create(requireNotNull(appContext.reactContext)).also { cachedManager = it }
  }
  override fun definition() = ModuleDefinition {
    Name("PlayAppUpdates")
    AsyncFunction("check") { promise: Promise ->
      manager().appUpdateInfo.addOnSuccessListener { info ->
        promise.resolve(mapOf(
          "available" to (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE && info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)),
          "downloaded" to (info.installStatus() == InstallStatus.DOWNLOADED),
          "downloading" to (info.installStatus() == InstallStatus.DOWNLOADING || info.installStatus() == InstallStatus.PENDING),
          "versionCode" to info.availableVersionCode()
        ))
      }.addOnFailureListener { promise.reject("PLAY_UPDATE_CHECK", it.message, it) }
    }
    AsyncFunction("start") { promise: Promise ->
      manager().appUpdateInfo.addOnSuccessListener { info ->
        val activity = appContext.currentActivity
        if (activity == null || info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE || !info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
          promise.resolve(false)
        } else {
          activity.runOnUiThread {
            try {
              promise.resolve(manager().startUpdateFlowForResult(info, activity, AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), 9017))
            } catch (error: Exception) { promise.reject("PLAY_UPDATE_START", error.message, error) }
          }
        }
      }.addOnFailureListener { promise.reject("PLAY_UPDATE_START", it.message, it) }
    }
    AsyncFunction("complete") { promise: Promise ->
      manager().appUpdateInfo.addOnSuccessListener { info ->
        if (info.installStatus() != InstallStatus.DOWNLOADED) promise.resolve(false)
        else manager().completeUpdate().addOnSuccessListener { promise.resolve(true) }.addOnFailureListener { promise.reject("PLAY_UPDATE_COMPLETE", it.message, it) }
      }.addOnFailureListener { promise.reject("PLAY_UPDATE_COMPLETE", it.message, it) }
    }
    OnDestroy { cachedManager = null }
  }
}
