package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.console.copy
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun IntegrateScreen(state: ConsoleUiState) {
    val context = LocalContext.current
    val pk = state.selected?.publicKey ?: "pk_live_YOUR_KEY"
    val url = com.example.fingerprintdemo.console.Backend.FUNCTIONS_URL
    val kotlin = """
object AdaptiveAuth {
    const val API_URL = "$url"
    const val PUBLIC_KEY = "$pk"
}
    """.trimIndent()
    val backend = """
const res = await fetch("$url/create-session", {
  method: "POST",
  headers: {
    "Authorization": "Bearer " + process.env.ADAPTIVE_AUTH_SECRET_KEY,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ userId, location: { lat, lng } })
});
    """.trimIndent()

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = "Integrate",
            lede = "Paste the public key into Kotlin. The APK never holds the secret key.",
        )
        ConsoleCard {
            Text("Drop into your Android app", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Text("No extra Gradle dependency. Only the public key ships in the app.", color = Muted, fontSize = 12.sp)
            CodeBlock(kotlin)
            PrimaryButton("Copy Kotlin") { copy(context, kotlin) }
        }
        ConsoleCard {
            Text("Keep the secret on your server", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Text("Your login API calls create-session, then returns sessionId only when step-up is required.", color = Muted, fontSize = 12.sp)
            CodeBlock(backend)
            PrimaryButton("Copy backend") { copy(context, backend) }
        }
        ConsoleCard {
            Text("Android endpoints", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Text("POST /create-session     Authorization: Bearer sk_live_…", fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = Ink)
            Text("POST /verify-token       Authorization: Bearer sk_live_…", fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = Ink)
            Text("POST /enroll-start       x-public-key: pk_live_…", fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = Ink)
            Text("POST /verify-complete    x-public-key: pk_live_…", fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = Ink)
        }
    }
}

@Composable
private fun CodeBlock(text: String) {
    Text(
        text,
        modifier = Modifier
            .fillMaxWidth()
            .background(CodeBg, RoundedCornerShape(8.dp))
            .padding(12.dp),
        fontFamily = FontFamily.Monospace,
        fontSize = 12.sp,
        color = Ink,
    )
}
