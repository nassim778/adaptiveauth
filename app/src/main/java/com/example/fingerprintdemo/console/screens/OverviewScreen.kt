package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.ui.draw.clip
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.InkDeep
import com.example.fingerprintdemo.ui.theme.MintDark
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.Backend
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.CopyRow
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.console.TenantApp
import com.example.fingerprintdemo.console.shortDate
import com.example.fingerprintdemo.ui.theme.Line
import com.example.fingerprintdemo.ui.theme.Mint
import com.example.fingerprintdemo.ui.theme.MintDim
import com.example.fingerprintdemo.ui.theme.Muted
import com.example.fingerprintdemo.ui.theme.Warn

@Composable
fun OverviewScreen(
    state: ConsoleUiState,
    onSelectApp: (String) -> Unit,
    onCreate: () -> Unit,
    onRefresh: () -> Unit,
) {
    val app = state.selected
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = "Your apps",
            lede = "Each app gets a public key for the client and a secret key for your server.",
        )

        ConsoleCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Apps  ${state.apps.size} of ${state.appLimit}", fontWeight = FontWeight.SemiBold, fontSize = 14.sp,
                    modifier = Modifier.weight(1f))
                OutlinedButton(onClick = onRefresh, enabled = !state.loading) { Text(if (state.loading) "Loading…" else "Refresh", fontSize = 12.sp) }
            }
            if (state.apps.isEmpty() && !state.loading) {
                Text("No apps yet. Create one to get your API keys.", color = Muted, fontSize = 13.sp)
            }
            state.apps.forEach { AppRow(it, selected = it.id == app?.id) { onSelectApp(it.id) } }
            PrimaryButton(
                "New app",
                modifier = Modifier.fillMaxWidth(),
                enabled = !state.busy && state.apps.size < state.appLimit,
                onClick = onCreate,
            )
        }

        if (app != null) {
            ConsoleCard {
                Text("Keys for ${app.name}", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                CopyRow("API base URL", "All client and server calls", Backend.FUNCTIONS_URL)
                CopyRow("Public key", "x-public-key header. Safe to ship in your app.", app.publicKey)
                Text(
                    "The secret key is shown only once, when you create the app or rotate it in Settings. " +
                        "Keep it on your server as ADAPTIVE_AUTH_SECRET_KEY. Never put it in an APK.",
                    color = Warn,
                    fontSize = 13.sp,
                )
            }
        }
    }
}

@Composable
private fun AppRow(app: TenantApp, selected: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(if (selected) MintDim else androidx.compose.ui.graphics.Color.Transparent, shape)
            .border(if (selected) 1.5.dp else 1.dp, if (selected) Mint else Line, shape)
            .clickable(onClick = onClick)
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(40.dp).background(if (selected) Mint else CodeBg, RoundedCornerShape(12.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Text(app.name.take(1).uppercase(), fontWeight = FontWeight.Bold, fontSize = 16.sp,
                color = if (selected) InkDeep else MintDark)
        }
        Column(Modifier.weight(1f).padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(app.name, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
        val parts = buildList {
            add("${app.locationRadiusKm.toInt()} km radius")
            if (app.webOrigins.isNotEmpty()) add("${app.webOrigins.size} website${if (app.webOrigins.size > 1) "s" else ""}")
            if (app.androidSignatures.isNotEmpty()) add("Android passkeys")
            add("created ${shortDate(app.createdAt)}")
        }
        Text(parts.joinToString("  ·  "), color = Muted, fontSize = 12.sp)
        }
    }
}
