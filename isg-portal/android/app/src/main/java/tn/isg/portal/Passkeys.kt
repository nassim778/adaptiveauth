package tn.isg.portal

import android.app.Activity
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException

/** What the view model wants Android to do with the phone's fingerprint / face (a passkey). */
sealed interface PasskeyRequest {
    val optionsJson: String
    data class Create(override val optionsJson: String) : PasskeyRequest
    data class Get(override val optionsJson: String) : PasskeyRequest
}

class PasskeyCancelled : Exception("Cancelled. Choose a method to continue.")

/**
 * Runs the passkey ceremony with Android's Credential Manager. The phone shows its own
 * fingerprint / face prompt; the result is signed JSON that AdaptiveAuth verifies on the server.
 */
object Passkeys {
    suspend fun run(activity: Activity, request: PasskeyRequest): String {
        val manager = CredentialManager.create(activity)
        return when (request) {
            is PasskeyRequest.Create -> try {
                val res = manager.createCredential(activity, CreatePublicKeyCredentialRequest(request.optionsJson))
                (res as CreatePublicKeyCredentialResponse).registrationResponseJson
            } catch (e: CreateCredentialCancellationException) {
                throw PasskeyCancelled()
            } catch (e: CreateCredentialException) {
                throw Exception(friendly(e.errorMessage?.toString()))
            }
            is PasskeyRequest.Get -> try {
                val res = manager.getCredential(activity, GetCredentialRequest(listOf(GetPublicKeyCredentialOption(request.optionsJson))))
                (res.credential as PublicKeyCredential).authenticationResponseJson
            } catch (e: GetCredentialCancellationException) {
                throw PasskeyCancelled()
            } catch (e: NoCredentialException) {
                throw Exception("No fingerprint/face key for this account on this phone. It may have been set up on another device.")
            } catch (e: GetCredentialException) {
                throw Exception(friendly(e.errorMessage?.toString()))
            }
        }
    }

    private fun friendly(detail: String?) =
        "Your phone couldn't use fingerprint/face here" + (detail?.let { " ($it)" } ?: "") +
            ". Make sure a screen lock and a Google account are set up, or choose the drawing instead."
}
