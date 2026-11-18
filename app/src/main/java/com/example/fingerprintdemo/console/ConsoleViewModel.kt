package com.example.fingerprintdemo.console

import android.app.Application
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class AuthStage { Starting, SignedOut, Locked, SignedIn }

data class ConsoleUiState(
    val auth: AuthStage = AuthStage.Starting,
    val email: String? = null,
    val apps: List<TenantApp> = emptyList(),
    val appLimit: Int = 5,
    val selectedAppId: String? = null,
    val activity: Activity? = null,
    val loading: Boolean = false, // background refresh
    val busy: Boolean = false,    // a user action is in flight
    val message: String? = null,
    val reveal: SecretReveal? = null,
) {
    val selected: TenantApp?
        get() = apps.firstOrNull { it.id == selectedAppId } ?: apps.firstOrNull()
}

class ConsoleViewModel(application: Application) : AndroidViewModel(application) {
    private val store = SessionStore(application)
    private var session: DevSession? = null
    private val api = ConsoleApi { session?.accessToken ?: throw ApiError(401, "Please sign in again.") }

    private val _state = MutableStateFlow(ConsoleUiState())
    val state: StateFlow<ConsoleUiState> = _state

    /** Biometric unlock is used when the phone has a fingerprint / face or a screen lock set up. */
    val canUseBiometrics: Boolean = BiometricManager.from(application)
        .canAuthenticate(UNLOCK_AUTHENTICATORS) == BiometricManager.BIOMETRIC_SUCCESS

    init {
        val saved = store.load()
        when {
            saved == null -> _state.update { it.copy(auth = AuthStage.SignedOut) }
            canUseBiometrics -> _state.update { it.copy(auth = AuthStage.Locked, email = saved.email) }
            else -> unlock()
        }
    }

    // ---------------- account ----------------

    fun signIn(email: String, password: String) = action {
        val s = withContext(Dispatchers.IO) { DeveloperAuth.signIn(email.trim(), password) }
        startSession(s)
    }

    fun signUp(email: String, password: String) = action {
        val needsConfirm = withContext(Dispatchers.IO) { DeveloperAuth.signUp(email.trim(), password) }
        if (needsConfirm) {
            say("Check your inbox and confirm your email, then sign in.")
        } else {
            startSession(withContext(Dispatchers.IO) { DeveloperAuth.signIn(email.trim(), password) })
        }
    }

    fun sendPasswordReset(email: String) = action {
        if (email.isBlank()) throw ApiError(400, "Enter your email first.")
        withContext(Dispatchers.IO) { DeveloperAuth.sendPasswordReset(email.trim()) }
        say("If that account exists, a reset link is on its way.")
    }

    /** After the biometric prompt (or straight away when the phone has none): refresh the saved session. */
    fun unlock() = action {
        val saved = store.load() ?: return@action signOutLocally("Please sign in again.")
        try {
            startSession(withContext(Dispatchers.IO) { DeveloperAuth.refresh(saved.refreshToken, saved.email) })
        } catch (e: ApiError) {
            if (e.status == 0) throw e // offline: stay on the unlock screen and let them retry
            signOutLocally("Your session ended. Please sign in again.")
        }
    }

    fun signOut() {
        val token = session?.accessToken
        signOutLocally(null)
        if (token != null) viewModelScope.launch(Dispatchers.IO) { DeveloperAuth.signOut(token) }
    }

    private suspend fun startSession(s: DevSession) {
        session = s
        store.save(s)
        _state.update { it.copy(auth = AuthStage.SignedIn, email = s.email) }
        loadApps()
    }

    private fun signOutLocally(message: String?) {
        session = null
        store.clear()
        _state.value = ConsoleUiState(auth = AuthStage.SignedOut, message = message)
    }

    // ---------------- apps ----------------

    fun refresh() {
        if (_state.value.auth != AuthStage.SignedIn) return
        viewModelScope.launch {
            _state.update { it.copy(loading = true) }
            try {
                loadApps()
            } catch (e: Exception) {
                handleError(e)
            } finally {
                _state.update { it.copy(loading = false) }
            }
        }
    }

    fun selectApp(id: String) {
        _state.update { it.copy(selectedAppId = id, activity = null) }
        loadActivity()
    }

    fun createApp(name: String, origins: List<String>, radiusKm: Double) = action {
        val created = authed { api.createApp(name, origins, radiusKm) }
        _state.update {
            it.copy(
                apps = listOf(created.app) + it.apps,
                selectedAppId = created.app.id,
                activity = null,
                reveal = SecretReveal("Save your secret key", created.secretKey, created.app.publicKey),
            )
        }
    }

    fun saveSettings(app: TenantApp, name: String, radiusKm: Double, origins: List<String>, passkeyRpId: String) = action {
        val updated = authed {
            api.updateApp(app.id, name = name, origins = origins, radiusKm = radiusKm, passkeyRpId = passkeyRpId)
        }
        replaceApp(updated)
        say("Settings saved.")
    }

    /** Adds an Android signing certificate to the app's allowed origins (saved right away). */
    fun addAndroidSignature(app: TenantApp, fingerprint: String) = action {
        val origin = AndroidSignature.toOrigin(fingerprint).getOrElse { throw ApiError(400, it.message ?: "Invalid fingerprint") }
        if (origin in app.allowedOrigins) return@action say("That signature is already allowed.")
        replaceApp(authed { api.updateApp(app.id, origins = app.allowedOrigins + origin) })
        say("Android signature added.")
    }

    fun removeOrigin(app: TenantApp, origin: String) = action {
        replaceApp(authed { api.updateApp(app.id, origins = app.allowedOrigins - origin) })
        say("Removed.")
    }

    fun rotateSecret(app: TenantApp) = action {
        val secret = authed { api.rotateSecret(app.id) }
        _state.update { it.copy(reveal = SecretReveal("New secret key", secret)) }
    }

    fun deleteApp(app: TenantApp) = action {
        authed { api.deleteApp(app.id) }
        _state.update { s ->
            val rest = s.apps.filterNot { it.id == app.id }
            s.copy(apps = rest, selectedAppId = rest.firstOrNull()?.id, activity = null)
        }
        say("${app.name} deleted.")
        loadActivity()
    }

    fun loadActivity() {
        val app = _state.value.selected ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true) }
            try {
                val activity = authed { api.activity(app.id) }
                _state.update { if (it.selected?.id == app.id) it.copy(activity = activity) else it }
            } catch (e: Exception) {
                handleError(e)
            } finally {
                _state.update { it.copy(loading = false) }
            }
        }
    }

    fun consumeMessage() = _state.update { it.copy(message = null) }
    fun consumeReveal() = _state.update { it.copy(reveal = null) }

    // ---------------- plumbing ----------------

    private suspend fun loadApps() {
        val list = authed { api.listApps() }
        _state.update { s ->
            s.copy(
                apps = list.apps,
                appLimit = list.limit,
                selectedAppId = s.selectedAppId?.takeIf { id -> list.apps.any { it.id == id } } ?: list.apps.firstOrNull()?.id,
            )
        }
        loadActivity()
    }

    private fun replaceApp(app: TenantApp) =
        _state.update { s -> s.copy(apps = s.apps.map { if (it.id == app.id) app else it }) }

    /** Runs an API call with a fresh access token; on 401 refreshes once and retries. */
    private suspend fun <T> authed(block: () -> T): T = withContext(Dispatchers.IO) {
        val current = session ?: throw ApiError(401, "Please sign in again.")
        if (!current.isFresh) refreshSession(current)
        try {
            block()
        } catch (e: ApiError) {
            if (e.status != 401) throw e
            refreshSession(session ?: throw e)
            block()
        }
    }

    private fun refreshSession(current: DevSession) {
        val next = try {
            DeveloperAuth.refresh(current.refreshToken, current.email)
        } catch (e: ApiError) {
            // Refresh token revoked or expired: treat as signed out (offline stays an ordinary error)
            throw if (e.status == 0) e else ApiError(401, "Your session ended. Please sign in again.")
        }
        session = next
        store.save(next)
    }

    private fun handleError(e: Exception) {
        if (e is ApiError && e.status == 401 && _state.value.auth == AuthStage.SignedIn) {
            signOutLocally("Your session ended. Please sign in again.")
        } else {
            say(e.message ?: "Something went wrong.")
        }
    }

    private fun say(message: String) = _state.update { it.copy(message = message) }

    private fun action(block: suspend () -> Unit) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            try {
                block()
            } catch (e: Exception) {
                handleError(e)
            } finally {
                _state.update { it.copy(busy = false) }
            }
        }
    }

    companion object {
        /** Fingerprint / face, or the phone's PIN / pattern. STRONG + credential needs Android 11+. */
        val UNLOCK_AUTHENTICATORS: Int =
            (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) BiometricManager.Authenticators.BIOMETRIC_STRONG
            else BiometricManager.Authenticators.BIOMETRIC_WEAK) or BiometricManager.Authenticators.DEVICE_CREDENTIAL
    }
}
