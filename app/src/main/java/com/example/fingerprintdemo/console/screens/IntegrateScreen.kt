package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.Backend
import com.example.fingerprintdemo.console.ClientTemplate
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.console.copy
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.Danger
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun IntegrateScreen(state: ConsoleUiState) {
    val context = LocalContext.current
    val app = state.selected
    val client = ClientTemplate.client(Backend.FUNCTIONS_URL, app?.publicKey ?: "pk_live_YOUR_KEY")
    val backend = ClientTemplate.backend(Backend.FUNCTIONS_URL)

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = app?.let { "Integrate · ${it.name}" } ?: "Integrate",
            lede = "Add AdaptiveAuth to an Android app: your server asks for a decision, the app runs the second factor, your server checks the token.",
        )

        ConsoleCard {
            Step("1", "Your server asks for a decision")
            Text(
                "After the password check, call create-session with the SECRET key. Only send a sessionId to the app when the answer is enroll_required or step_up.",
                color = Muted, fontSize = 12.sp,
            )
            CodeBlock(backend)
            PrimaryButton("Copy server code") { copy(context, backend) }
        }

        ConsoleCard {
            Step("2", "Add the client to your app")
            Text("Gradle dependencies (only for passkeys):", color = Muted, fontSize = 12.sp)
            CodeBlock(ClientTemplate.GRADLE)
            Text(
                "AdaptiveAuth.kt, already filled in with this app's public key. It covers passkey and drawing, first sign-in and step-up.",
                color = Muted, fontSize = 12.sp,
            )
            CodeBlock(client, maxHeight = 360)
            PrimaryButton("Copy AdaptiveAuth.kt") { copy(context, client) }
        }

        ConsoleCard {
            Step("3", "Passkeys: allow your app")
            when {
                app == null -> Text("Create an app first.", color = Muted, fontSize = 13.sp)
                app.androidSignatures.isNotEmpty() && app.passkeyRpId != null -> Text(
                    "Ready: ${app.androidSignatures.size} signing certificate(s) allowed, passkey domain ${app.passkeyRpId}. " +
                        "Make sure that domain serves the assetlinks.json shown in Settings.",
                    color = MintDark, fontSize = 13.sp,
                )
                else -> Text(
                    "Not set up yet. In Settings, add your app's SHA-256 signing certificate and a passkey domain, " +
                        "then serve the generated assetlinks.json on that domain. Until then, use the drawing.",
                    color = Danger, fontSize = 13.sp,
                )
            }
        }

        ConsoleCard {
            Text("Endpoints", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            listOf(
                "Server   Authorization: Bearer sk_live_…",
                "  POST /create-session",
                "  POST /verify-token",
                "App      x-public-key: pk_live_…",
                "  POST /enroll-start · /enroll-complete",
                "  POST /verify-start · /verify-complete",
            ).forEach { Text(it, fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = Ink) }
        }
    }
}

@Composable
private fun Step(n: String, title: String) {
    Text("STEP $n", color = MintDark, fontWeight = FontWeight.SemiBold, fontSize = 11.sp, letterSpacing = 1.sp)
    Text(title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
}

@Composable
private fun CodeBlock(text: String, maxHeight: Int? = null) {
    val modifier = Modifier
        .fillMaxWidth()
        .let { if (maxHeight != null) it.heightIn(max = maxHeight.dp).verticalScroll(rememberScrollState()) else it }
        .background(CodeBg, RoundedCornerShape(8.dp))
        .horizontalScroll(rememberScrollState())
        .padding(12.dp)
    Text(text, modifier = modifier, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Ink, softWrap = false)
}
