package com.example.fingerprintdemo.console

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ConsoleUiState(
    val host: String = DEFAULT_HOST,
    val online: Boolean = false,
    val statusLabel: String = "Checking API…",
    val apps: List<TenantApp> = emptyList(),
    val selectedAppId: String? = null,
    val sessions: List<AuthSession> = emptyList(),
    val audit: List<AuditEvent> = emptyList(),
    val loading: Boolean = false,
    val message: String? = null,
    val newSecret: String? = null,
    val newPublic: String? = null,
) {
    val selected: TenantApp?
        get() = apps.firstOrNull { it.id == selectedAppId } ?: apps.firstOrNull()

    val emulatorFunctionsUrl: String
        get() = host.trimEnd('/') + "/functions/v1"

    companion object {
        const val DEFAULT_HOST = "http://10.0.2.2:54321"
    }
}

class ConsoleViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = application.getSharedPreferences("adaptiveauth", Context.MODE_PRIVATE)
    private val _state = MutableStateFlow(
        ConsoleUiState(host = prefs.getString(KEY_HOST, ConsoleUiState.DEFAULT_HOST) ?: ConsoleUiState.DEFAULT_HOST),
    )
    val state: StateFlow<ConsoleUiState> = _state

    init {
        refresh()
    }

    fun setHost(host: String) {
        val cleaned = host.trim().trimEnd('/')
        prefs.edit().putString(KEY_HOST, cleaned).apply()
        _state.update { it.copy(host = cleaned) }
        refresh()
    }

    fun selectApp(id: String) {
        _state.update { it.copy(selectedAppId = id) }
        loadActivity()
    }

    fun consumeMessage() {
        _state.update { it.copy(message = null) }
    }

    fun consumeNewKeys() {
        _state.update { it.copy(newSecret = null, newPublic = null) }
    }

    fun refresh() {
        viewModelScope.launch(Dispatchers.IO) {
            _state.update { it.copy(loading = true) }
            try {
                val api = ConsoleApi(_state.value.host)
                val health = api.health()
                val apps = api.listApps()
                _state.update {
                    it.copy(
                        online = health.ok,
                        statusLabel = if (health.ok) "Android API live" else "API degraded",
                        apps = apps,
                        selectedAppId = it.selectedAppId?.takeIf { id -> apps.any { app -> app.id == id } }
                            ?: apps.firstOrNull()?.id,
                        loading = false,
                        message = null,
                    )
                }
                loadActivityLocked()
            } catch (err: Exception) {
                _state.update {
                    it.copy(
                        online = false,
                        statusLabel = "API offline",
                        loading = false,
                        message = err.message ?: "Could not reach the AdaptiveAuth server",
                    )
                }
            }
        }
    }

    fun loadActivity() {
        viewModelScope.launch(Dispatchers.IO) {
            try {
                loadActivityLocked()
            } catch (err: Exception) {
                _state.update { it.copy(message = err.message) }
            }
        }
    }

    fun createApp(name: String, packageName: String, radiusKm: Double) {
        viewModelScope.launch(Dispatchers.IO) {
            try {
                val created = ConsoleApi(_state.value.host).createApp(name, packageName, radiusKm)
                val apps = ConsoleApi(_state.value.host).listApps()
                _state.update {
                    it.copy(
                        apps = apps,
                        selectedAppId = created.id,
                        newPublic = created.publicKey,
                        newSecret = created.secretKey,
                        message = "App created. Save the secret key now.",
                    )
                }
            } catch (err: Exception) {
                _state.update { it.copy(message = err.message) }
            }
        }
    }

    private fun loadActivityLocked() {
        val api = ConsoleApi(_state.value.host)
        val appId = _state.value.selectedAppId
        val sessions = api.listSessions(appId)
        val audit = api.listAudit(appId)
        _state.update { it.copy(sessions = sessions, audit = audit) }
    }

    companion object {
        private const val KEY_HOST = "host"
    }
}
