package com.example.fingerprintdemo.console

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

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
