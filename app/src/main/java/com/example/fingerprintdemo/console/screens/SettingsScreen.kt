package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.AndroidSignature
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.console.TenantApp
import com.example.fingerprintdemo.console.copy
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.Danger
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun SettingsScreen(
    state: ConsoleUiState,
    onSave: (TenantApp, String, Double, List<String>, String) -> Unit,
    onAddSignature: (TenantApp, String) -> Unit,
    onRemoveOrigin: (TenantApp, String) -> Unit,
    onRotate: (TenantApp) -> Unit,
    onDelete: (TenantApp) -> Unit,
) {
    val app = state.selected
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = app?.let { "Settings · ${it.name}" } ?: "Settings",
            lede = "Who may call AdaptiveAuth with this app's public key, and when to ask for the second factor.",
        )
        if (app == null) {
            Text("Create an app first.", color = Muted)
            return@Column
        }
        // key(app) so the fields reset when another app is selected or the server returns new values
        androidx.compose.runtime.key(app) {
            GeneralCard(app, state.busy, onSave)
            AndroidPasskeysCard(app, state.busy, onAddSignature, onRemoveOrigin)
            DangerCard(app, state.busy, onRotate, onDelete)
        }
    }
}

@Composable
private fun GeneralCard(app: TenantApp, busy: Boolean, onSave: (TenantApp, String, Double, List<String>, String) -> Unit) {
    var name by rememberSaveable { mutableStateOf(app.name) }
    var radius by rememberSaveable { mutableStateOf(app.locationRadiusKm.let { if (it % 1.0 == 0.0) it.toInt().toString() else it.toString() }) }
    var websites by rememberSaveable { mutableStateOf(app.webOrigins.joinToString("\n")) }
    var rpId by rememberSaveable { mutableStateOf(app.passkeyRpId.orEmpty()) }
    val radiusValue = radius.toDoubleOrNull()

    ConsoleCard {
        Text("General", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        OutlinedTextField(name, { name = it }, label = { Text("App name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(
            radius, { radius = it },
            label = { Text("Step-up radius (km)") },
            supportingText = { Text("Sign-ins farther than this from the user's last location need the second factor.") },
            isError = radiusValue == null || radiusValue !in 1.0..20000.0,
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            websites, { websites = it },
            label = { Text("Allowed websites") },
            placeholder = { Text("https://app.example.com") },
            supportingText = { Text("One origin per line, for the browser SDK. https only (http for localhost).") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            rpId, { rpId = it.trim() },
            label = { Text("Passkey domain (Android)") },
            placeholder = { Text("auth.example.com") },
            supportingText = { Text("Only for passkeys in an Android app. Must serve /.well-known/assetlinks.json.") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
            modifier = Modifier.fillMaxWidth(),
        )
        PrimaryButton(
            "Save settings",
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy && name.isNotBlank() && radiusValue != null && radiusValue in 1.0..20000.0,
        ) {
            val sites = websites.split('\n', ',', ' ').map { it.trim().trimEnd('/') }.filter { it.isNotEmpty() }
            // Android signatures are managed in their own card and kept as they are
            onSave(app, name.trim(), radiusValue!!, sites + app.androidSignatures, rpId)
        }
    }
}

@Composable
private fun AndroidPasskeysCard(
    app: TenantApp,
    busy: Boolean,
    onAdd: (TenantApp, String) -> Unit,
    onRemove: (TenantApp, String) -> Unit,
) {
    val context = LocalContext.current
    var fingerprint by rememberSaveable { mutableStateOf("") }
    var packageName by rememberSaveable { mutableStateOf("") }
    val preview = fingerprint.takeIf { it.isNotBlank() }?.let { AndroidSignature.toOrigin(it) }

    ConsoleCard {
        Text("Android app passkeys", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        Text(
            "To use fingerprint / face passkeys in your Android app, allow its signing certificate. " +
                "Get the SHA-256 with ./gradlew signingReport (debug and release keys differ: add both).",
            color = Muted, fontSize = 12.sp,
        )
        if (app.androidSignatures.isEmpty()) {
            Text("No Android signatures yet.", color = Muted, fontSize = 13.sp)
        }
        app.androidSignatures.forEach { origin ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    AndroidSignature.toFingerprint(origin) ?: origin,
                    fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Ink,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = { onRemove(app, origin) }, enabled = !busy) { Text("Remove", color = Danger, fontSize = 12.sp) }
            }
        }
        OutlinedTextField(
            fingerprint, { fingerprint = it },
            label = { Text("SHA-256 certificate fingerprint") },
            placeholder = { Text("07:BD:C5:…:38:3C") },
            isError = preview?.isFailure == true,
            supportingText = {
                preview?.fold(
                    onSuccess = { Text(it, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = MintDark) },
                    onFailure = { Text(it.message.orEmpty()) },
                )
            },
            modifier = Modifier.fillMaxWidth(),
        )
        PrimaryButton(
            "Add signature",
            modifier = Modifier.fillMaxWidth(),
            enabled = !busy && preview?.isSuccess == true,
        ) {
            onAdd(app, fingerprint)
            fingerprint = ""
        }

        if (app.androidSignatures.isNotEmpty()) {
            Text("assetlinks.json", fontWeight = FontWeight.Medium, fontSize = 13.sp)
            Text(
                "Serve this at https://${app.passkeyRpId ?: "<passkey domain>"}/.well-known/assetlinks.json",
                color = Muted, fontSize = 12.sp,
            )
            OutlinedTextField(
                packageName, { packageName = it.trim() },
                label = { Text("Your applicationId") },
                placeholder = { Text("com.example.myapp") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            val json = AndroidSignature.assetLinks(packageName.ifBlank { "com.example.myapp" }, app.androidSignatures)
            Text(
                json,
                modifier = Modifier.fillMaxWidth().background(CodeBg, RoundedCornerShape(8.dp)).padding(12.dp),
                fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Ink,
            )
            OutlinedButton(onClick = { copy(context, json) }) { Text("Copy assetlinks.json", fontSize = 12.sp) }
            if (app.passkeyRpId == null) {
                Text("Set the passkey domain in General, or passkeys from the app are refused.", color = Danger, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun DangerCard(app: TenantApp, busy: Boolean, onRotate: (TenantApp) -> Unit, onDelete: (TenantApp) -> Unit) {
    var confirmRotate by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }

    ConsoleCard {
        Text("Danger zone", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Danger)
        Text("Rotating creates a new secret key; the current one stops working immediately.", color = Muted, fontSize = 12.sp)
        OutlinedButton(onClick = { confirmRotate = true }, enabled = !busy, modifier = Modifier.fillMaxWidth()) { Text("Rotate secret key") }
        Text("Deleting revokes both keys and removes the app's users, enrolled factors and sessions.", color = Muted, fontSize = 12.sp)
        OutlinedButton(
            onClick = { confirmDelete = true },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = Danger),
        ) { Text("Delete app") }
    }

    if (confirmRotate) {
        ConfirmDialog(
            title = "Rotate secret key?",
            body = "Your server's current ADAPTIVE_AUTH_SECRET_KEY for ${app.name} stops working right away. Update it immediately.",
            confirm = "Rotate key",
            onConfirm = { confirmRotate = false; onRotate(app) },
            onDismiss = { confirmRotate = false },
        )
    }
    if (confirmDelete) {
        ConfirmDialog(
            title = "Delete ${app.name}?",
            body = "This permanently revokes the keys and deletes the app's users, their enrolled factors and sessions. It cannot be undone.",
            confirm = "Delete app",
            onConfirm = { confirmDelete = false; onDelete(app) },
            onDismiss = { confirmDelete = false },
        )
    }
}

@Composable
private fun ConfirmDialog(title: String, body: String, confirm: String, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(body) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(confirm, color = Danger) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
