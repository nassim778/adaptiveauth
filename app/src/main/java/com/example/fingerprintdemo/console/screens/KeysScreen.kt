package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.CopyRow
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.ui.theme.Warn

@Composable
fun KeysScreen(state: ConsoleUiState, onSelectApp: (String) -> Unit) {
    val app = state.selected
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = "API keys",
            lede = "Copy the base URL and public key into your Android project. Keep the secret on the server.",
        )
        ConsoleCard {
            Text("Credentials", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            AppPicker(state, onSelectApp)
            CopyRow("App name", "Android tenant", app?.name ?: "—")
            CopyRow("Package / applicationId", "Bound to this key", app?.packageName ?: app?.allowedOrigins?.firstOrNull() ?: "—")
            CopyRow("API base URL", "All Android calls", state.emulatorFunctionsUrl)
            CopyRow("Public key", "x-public-key header", app?.publicKey ?: "—")
            CopyRow("Location radius", "Step-up threshold", app?.let { "${it.locationRadiusKm} km" } ?: "—")
            Text(
                "The secret key is shown only once when you create an app. Store it as ADAPTIVE_AUTH_SECRET_KEY. Never put it in the APK.",
                color = Warn,
                fontSize = 13.sp,
            )
        }
    }
}
