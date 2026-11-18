package tn.isg.portal

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import tn.isg.portal.net.AdaptiveAuthClient
import tn.isg.portal.net.ApiException
import tn.isg.portal.net.Drawing
import tn.isg.portal.net.GeoPoint
import tn.isg.portal.net.LoginResult
import tn.isg.portal.net.PortalApi
import tn.isg.portal.net.PortalData
import tn.isg.portal.net.Student
import kotlin.math.roundToInt

enum class Stage {
    Restoring,    // app start: checking a saved session
    Login,
    Signup,
    ChooseFactor, // new account / first sign-in: pick fingerprint, face or drawing
    Enroll,       // drawing set-up (3 samples)
    Verify,       // drawing step-up
    Passkey,      // fingerprint / face (set-up or step-up), handled by the phone
    Portal,
}

data class UiState(
    val stage: Stage = Stage.Login,
    val busy: Boolean = false,
    val error: String? = null,
    val notice: String? = null,
    val samplesSaved: Int = 0,
    val padVersion: Int = 0, // bump to clear the drawing pad
    val passkeyEnrolling: Boolean = false,
    val passkeyRequest: PasskeyRequest? = null, // the UI runs it with Credential Manager
    val student: Student? = null,
    val portal: PortalData? = null,
    val lastCheck: SignInCheck? = null, // shown on the portal after a fresh sign-in
)

/** What AdaptiveAuth decided for the last sign-in, explained to the student. */
data class SignInCheck(
    val outcome: Outcome,
    val place: String,
    val distanceKm: Double?,
    val method: String? = null, // "face" (fingerprint / face) or "drawing", when a second factor was used
) {
    enum class Outcome { Allowed, NewPlace, FirstSignIn }
}

const val ENROLL_SAMPLES = 3
private const val MIN_POINTS = 15

class PortalViewModel(application: Application) : AndroidViewModel(application) {
    private val store = SessionStore(application)
    private val _state = MutableStateFlow(UiState(stage = Stage.Restoring))
    val state: StateFlow<UiState> = _state

    // Pending sign-in (between password check and second factor)
    private var aaSessionId: String? = null
    private var pending: String? = null
    private var loginLocation: GeoPoint? = null
    private val samples = mutableListOf<Drawing>()
    private var check: SignInCheck? = null

    private var portalSession: String? = null

    init {
        restoreSession()
    }

    /** Reopens the portal with the saved session, if it is still valid. */
    private fun restoreSession() {
        val saved = store.load() ?: return resetToLogin(null)
        viewModelScope.launch {
            try {
                val data = PortalApi.portal(saved)
                portalSession = saved
                _state.value = UiState(stage = Stage.Portal, student = data.student, portal = data)
            } catch (e: ApiException) {
                if (e.status == 401) store.clear() // expired: sign in again
                resetToLogin(if (e.status == 0) e.message else null)
            } catch (e: Exception) {
                resetToLogin(null)
            }
        }
    }

    // ---------------- sign in / sign up ----------------

    /** [place] is how the student described where they are (shown in the sign-in check). */
    fun login(studentId: String, password: String, location: GeoPoint?, place: String) = launchBusy {
        loginLocation = location
        check = SignInCheck(SignInCheck.Outcome.Allowed, place, null)
        handleDecision(PortalApi.login(studentId.trim(), password, location))
    }

    fun signup(studentId: String, name: String, email: String, password: String) = launchBusy {
        loginLocation = null
        check = SignInCheck(SignInCheck.Outcome.FirstSignIn, "New account", null)
        handleDecision(PortalApi.signup(studentId.trim(), name.trim(), email.trim(), password))
    }

    fun dismissCheck() = _state.update { it.copy(lastCheck = null) }

    fun showSignup() = _state.update { UiState(stage = Stage.Signup) }
    fun showLogin() = resetToLogin(null)

    private suspend fun handleDecision(result: LoginResult) {
        when (result) {
            is LoginResult.LoggedIn -> {
                check = check?.copy(outcome = SignInCheck.Outcome.Allowed, distanceKm = result.distanceKm)
                openPortal(result.session, result.student)
            }
            is LoginResult.SecondFactor -> {
                aaSessionId = result.sessionId
                pending = result.pending
                samples.clear()
                check = check?.copy(
                    outcome = if (result.enroll) SignInCheck.Outcome.FirstSignIn else SignInCheck.Outcome.NewPlace,
                    distanceKm = result.distanceKm,
                    method = if (result.enroll) null else result.method,
                )
                when {
                    result.enroll -> _state.update {
                        it.copy(stage = Stage.ChooseFactor, error = null,
                            notice = "Choose how you'll confirm it's you when signing in from a new place.")
                    }
                    result.method == "face" -> {
                        _state.update { it.copy(notice = newPlaceNotice(result.distanceKm)) }
                        startPasskeyVerification()
                    }
                    else -> {
                        AdaptiveAuthClient.verifyStart(result.sessionId)
                        _state.update {
                            it.copy(stage = Stage.Verify, padVersion = it.padVersion + 1, notice = newPlaceNotice(result.distanceKm))
                        }
                    }
                }
            }
        }
    }

    private fun newPlaceNotice(distanceKm: Double?): String {
        val where = distanceKm?.let { "about ${it.roundToInt()} km from your usual place" } ?: "your location could not be confirmed"
        return "New sign-in location: $where."
    }

    // ---------------- choosing a method ----------------

    /** Fingerprint or face: both create a passkey; the phone shows whichever biometric it has set up. */
    fun choosePasskey() = launchBusy {
        check = check?.copy(method = "face")
        val options = AdaptiveAuthClient.enrollStart(aaSessionId!!, "face")
        _state.update {
            it.copy(stage = Stage.Passkey, passkeyEnrolling = true, passkeyRequest = PasskeyRequest.Create(options.toString()),
                notice = "Follow your phone's prompt to confirm with your fingerprint or face.")
        }
    }

    fun chooseDrawing() = launchBusy {
        check = check?.copy(method = "drawing")
        AdaptiveAuthClient.enrollStart(aaSessionId!!, "drawing")
        _state.update {
            it.copy(stage = Stage.Enroll, samplesSaved = 0, padVersion = it.padVersion + 1,
                notice = "Draw a personal pattern $ENROLL_SAMPLES times.")
        }
    }

    fun backToChoice() = _state.update { it.copy(stage = Stage.ChooseFactor, error = null, passkeyRequest = null) }

    // ---------------- passkeys ----------------

    private suspend fun startPasskeyVerification() {
        val res = AdaptiveAuthClient.verifyStart(aaSessionId!!)
        val options = res.getJSONObject("options")
        _state.update {
            it.copy(stage = Stage.Passkey, passkeyEnrolling = false, passkeyRequest = PasskeyRequest.Get(options.toString()))
        }
    }

    fun retryPasskey() = launchBusy {
        if (_state.value.passkeyEnrolling) choosePasskeyNow() else startPasskeyVerification()
    }

    private suspend fun choosePasskeyNow() {
        val options = AdaptiveAuthClient.enrollStart(aaSessionId!!, "face")
        _state.update { it.copy(passkeyRequest = PasskeyRequest.Create(options.toString())) }
    }

    /** Called by the UI with the signed JSON returned by Credential Manager. */
    fun onPasskeyResult(json: String) {
        val enrolling = _state.value.passkeyEnrolling
        _state.update { it.copy(passkeyRequest = null) }
        launchBusy(onError = ::handleVerifyError) {
            val token = if (enrolling) AdaptiveAuthClient.enrollCompletePasskey(aaSessionId!!, json)
            else AdaptiveAuthClient.verifyCompletePasskey(aaSessionId!!, json, loginLocation)
            finishSecondFactor(token)
        }
    }

    fun onPasskeyError(message: String) = _state.update { it.copy(passkeyRequest = null, error = message) }

    // ---------------- drawing ----------------

    fun submitDrawing(drawing: Drawing) {
        val points = drawing.sumOf { it.size }
        if (points < MIN_POINTS) {
            _state.update { it.copy(error = "Draw a bigger pattern (a simple shape with curves works well).", padVersion = it.padVersion + 1) }
            return
        }
        when (_state.value.stage) {
            Stage.Enroll -> saveSample(drawing)
            Stage.Verify -> verifyDrawing(drawing)
            else -> Unit
        }
    }

    private fun saveSample(drawing: Drawing) {
        samples += drawing
        if (samples.size < ENROLL_SAMPLES) {
            _state.update {
                it.copy(samplesSaved = samples.size, error = null, padVersion = it.padVersion + 1,
                    notice = "Saved ${samples.size} of $ENROLL_SAMPLES. Draw the same pattern again.")
            }
            return
        }
        _state.update { it.copy(samplesSaved = samples.size) }
        launchBusy(onError = {
            samples.clear()
            _state.update { s -> s.copy(samplesSaved = 0, padVersion = s.padVersion + 1) }
        }) {
            val token = AdaptiveAuthClient.enrollComplete(aaSessionId!!, samples.toList())
            finishSecondFactor(token)
        }
    }

    private fun verifyDrawing(drawing: Drawing) = launchBusy(onError = ::handleVerifyError) {
        val token = AdaptiveAuthClient.verifyComplete(aaSessionId!!, drawing, loginLocation)
        finishSecondFactor(token)
    }

    private fun handleVerifyError(e: Throwable) {
        _state.update { it.copy(padVersion = it.padVersion + 1) }
        // Locked out or session gone: start over from the sign-in screen
        if (e is ApiException && (e.status == 403 || e.status == 429 || e.body?.optBoolean("locked") == true ||
                e.message?.contains("not awaiting", ignoreCase = true) == true ||
                e.message?.contains("expired", ignoreCase = true) == true)
        ) {
            resetToLogin(e.message)
        }
    }

    // ---------------- portal ----------------

    private suspend fun finishSecondFactor(token: String) {
        val (session, student) = PortalApi.completeLogin(pending!!, token)
        openPortal(session, student)
    }

    private suspend fun openPortal(session: String, student: Student) {
        portalSession = session
        store.save(session)
        aaSessionId = null; pending = null; samples.clear()
        val data = PortalApi.portal(session)
        _state.update { UiState(stage = Stage.Portal, student = student, portal = data, lastCheck = check) }
        check = null
    }

    fun refreshPortal() = launchBusy(onError = { e ->
        if (e is ApiException && e.status == 401) {
            store.clear()
            portalSession = null
            resetToLogin("Your session ended. Please sign in again.")
        }
    }) {
        val session = portalSession ?: return@launchBusy resetToLogin(null)
        val data = PortalApi.portal(session)
        _state.update { it.copy(portal = data, error = null) }
    }

    fun clearPad() = _state.update { it.copy(padVersion = it.padVersion + 1, error = null) }

    fun cancel() = resetToLogin(null)

    fun logout() {
        portalSession = null
        store.clear()
        resetToLogin(null)
    }

    private fun resetToLogin(error: String?) {
        aaSessionId = null; pending = null; samples.clear(); check = null
        _state.value = UiState(stage = Stage.Login, error = error)
    }

    private fun launchBusy(onError: (Throwable) -> Unit = {}, block: suspend () -> Unit) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try {
                block()
            } catch (e: Throwable) {
                _state.update { it.copy(error = e.message ?: "Something went wrong.") }
                onError(e)
            } finally {
                _state.update { it.copy(busy = false) }
            }
        }
    }
}
