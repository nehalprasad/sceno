package expo.modules.installreferrer

import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads the Play Store install referrer: the `referrer=` the link page put on the Play link.
 * Resolves null when Play is missing, the API is unavailable, or the app wasn't installed from a link.
 */
class InstallReferrerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InstallReferrer")

    AsyncFunction("getReferrer") { promise: Promise ->
      val context = appContext.reactContext ?: return@AsyncFunction promise.resolve(null)
      val client = InstallReferrerClient.newBuilder(context).build()
      var settled = false
      fun finish(value: String?) {
        if (settled) return
        settled = true
        promise.resolve(value)
        runCatching { client.endConnection() }
      }
      try {
        client.startConnection(object : InstallReferrerStateListener {
          override fun onInstallReferrerSetupFinished(code: Int) {
            if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
              finish(runCatching { client.installReferrer.installReferrer }.getOrNull())
            } else finish(null)
          }
          override fun onInstallReferrerServiceDisconnected() = finish(null)
        })
      } catch (e: Exception) {
        finish(null)
      }
    }
  }
}
