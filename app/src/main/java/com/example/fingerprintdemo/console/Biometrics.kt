package com.example.fingerprintdemo.console

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

/** Unlocks the console with fingerprint / face or the phone's screen lock. */
fun promptUnlock(
    activity: FragmentActivity,
    authenticators: Int,
    onSuccess: () -> Unit,
    onError: (String) -> Unit,
) {
    val prompt = BiometricPrompt(
        activity,
        ContextCompat.getMainExecutor(activity),
        object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = onSuccess()
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                if (errorCode != BiometricPrompt.ERROR_USER_CANCELED && errorCode != BiometricPrompt.ERROR_CANCELED) {
                    onError(errString.toString())
                }
            }
            // onAuthenticationFailed: the system prompt already shows "not recognized" and lets them retry
        },
    )
    prompt.authenticate(
        BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock AdaptiveAuth")
            .setSubtitle("Confirm it's you to manage your apps")
            .setAllowedAuthenticators(authenticators) // includes DEVICE_CREDENTIAL, so no negative button
            .build(),
    )
}

fun promptBiometric(
    activity: FragmentActivity,
    onSuccess: () -> Unit,
    onFail: (String) -> Unit,
) {
    val manager = BiometricManager.from(activity)
    val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or
        BiometricManager.Authenticators.BIOMETRIC_WEAK
    when (manager.canAuthenticate(authenticators)) {
        BiometricManager.BIOMETRIC_SUCCESS -> Unit
        BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> {
            onFail("This device has no biometric hardware.")
            return
        }
        BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> {
            onFail("No Face / fingerprint enrolled on this device.")
            return
        }
        else -> {
            onFail("Biometrics are not available right now.")
            return
        }
    }

    val prompt = BiometricPrompt(
        activity,
        ContextCompat.getMainExecutor(activity),
        object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                onSuccess()
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                onFail(errString.toString())
            }

            override fun onAuthenticationFailed() {
                onFail("Not recognized. Your user can retry up to 3 times.")
            }
        },
    )
    prompt.authenticate(
        BiometricPrompt.PromptInfo.Builder()
            .setTitle("Confirm it’s you")
            .setSubtitle("Unusual location. Use Face / fingerprint to continue.")
            .setNegativeButtonText("Cancel")
            .setAllowedAuthenticators(authenticators)
            .build(),
    )
}
