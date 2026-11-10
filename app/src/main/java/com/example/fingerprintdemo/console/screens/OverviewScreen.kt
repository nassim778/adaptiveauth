package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.CopyRow
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.Muted

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OverviewScreen(
    state: ConsoleUiState,
    onSelectApp: (String) -> Unit,
    onSaveHost: (String) -> Unit,
    onRefresh: () -> Unit,
) {
    var host by remember(state.host) { mutableStateOf(state.host) }
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = "Overview",
            lede = "Create an Android app, copy its keys, then try Face ID and drawing in Quicklook.",
        )
        StepCard("01", "Create an Android app", "Provision a tenant. You get a public key for the APK and a secret for your backend.")
        StepCard("02", "Copy the API keys", "Public key goes in the Android client. Secret key stays on your server.")
        StepCard("03", "Call from login", "On password success, your backend hits create-session. Location risk triggers step-up.")

        ConsoleCard {
            Text("Server", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Text(
                "Emulator uses 10.0.2.2. A real phone needs your computer’s LAN IP.",
                color = Muted,
                fontSize = 12.sp,
            )
            OutlinedTextField(
                value = host,
                onValueChange = { host = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("API origin") },
                singleLine = true,
            )
            PrimaryButton("Save and ping", onClick = { onSaveHost(host) })
            Text(state.statusLabel, color = if (state.online) MintDark else Muted, fontSize = 13.sp)
        }

        ConsoleCard {
            Text("Selected Android app", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            AppPicker(state, onSelectApp)
            CopyRow("API base URL", "Android emulator uses 10.0.2.2", state.emulatorFunctionsUrl)
            CopyRow(
                "Public key",
                "Safe in the APK",
                state.selected?.publicKey ?: "Create an app to get a key",
            )
            PrimaryButton("Refresh", onClick = onRefresh)
        }
    }
}

@Composable
private fun StepCard(n: String, title: String, body: String) {
    ConsoleCard {
        Text(n, color = MintDark, fontWeight = FontWeight.Medium, fontSize = 11.sp)
        Text(title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        Text(body, color = Muted, fontSize = 13.sp)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppPicker(state: ConsoleUiState, onSelectApp: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val label = state.selected?.name ?: "No Android apps yet"
    ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
        OutlinedTextField(
            value = label,
            onValueChange = {},
            readOnly = true,
            modifier = Modifier
                .fillMaxWidth()
                .menuAnchor(),
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) },
        )
        ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            state.apps.forEach { app ->
                DropdownMenuItem(
                    text = { Text(app.name) },
                    onClick = {
                        onSelectApp(app.id)
                        expanded = false
                    },
                )
            }
        }
    }
}
