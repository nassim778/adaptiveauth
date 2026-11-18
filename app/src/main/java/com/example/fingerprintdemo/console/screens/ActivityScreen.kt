package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.console.UserSession
import com.example.fingerprintdemo.console.shortDateTime
import com.example.fingerprintdemo.ui.theme.Danger
import com.example.fingerprintdemo.ui.theme.Line
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.Muted
import com.example.fingerprintdemo.ui.theme.Warn

private enum class Filter(val label: String, val matches: (UserSession) -> Boolean) {
    All("All", { true }),
    Verified("Verified", { it.status == "verified" }),
    StepUp("Waiting", { it.status == "pending" || it.status == "step_up_required" }),
    Failed("Failed", { it.status == "failed" || it.status == "expired" }),
}

@Composable
fun ActivityScreen(state: ConsoleUiState, onRefresh: () -> Unit) {
    var filter by rememberSaveable { mutableStateOf(Filter.All) }
    val activity = state.activity
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = state.selected?.let { "Activity · ${it.name}" } ?: "Activity",
            lede = "The last 50 second-factor sessions and audit events for this app.",
        )
        if (state.selected == null) {
            Text("Create an app first.", color = Muted)
            return@Column
        }
        OutlinedButton(onClick = onRefresh, enabled = !state.loading) { Text(if (state.loading) "Loading…" else "Refresh") }

        ConsoleCard {
            Text("Sessions", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Filter.entries.forEach { f ->
                    FilterChip(selected = filter == f, onClick = { filter = f }, label = { Text(f.label, fontSize = 12.sp) })
                }
            }
            val sessions = activity?.sessions.orEmpty().filter(filter.matches)
            when {
                activity == null -> Text("Loading…", color = Muted, fontSize = 13.sp)
                sessions.isEmpty() -> Text(
                    if (filter == Filter.All) "No sign-ins needed a second factor yet." else "None.",
                    color = Muted, fontSize = 13.sp,
                )
                else -> sessions.forEachIndexed { i, s ->
                    if (i > 0) HorizontalDivider(color = Line)
                    SessionRow(s)
                }
            }
        }

        ConsoleCard {
            Text("Audit trail", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            val events = activity?.events.orEmpty()
            if (activity != null && events.isEmpty()) Text("No audit events yet.", color = Muted, fontSize = 13.sp)
            events.forEachIndexed { i, e ->
                if (i > 0) HorizontalDivider(color = Line)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(e.event, fontWeight = FontWeight.Medium, fontSize = 13.sp, modifier = Modifier.weight(1f),
                            color = if (e.event.contains("fail") || e.event.contains("reject") || e.event.contains("lock")) Danger else Color.Unspecified)
                        Text(shortDateTime(e.createdAt), color = Muted, fontSize = 11.sp)
                    }
                    if (e.metadata.isNotEmpty()) {
                        Text(e.metadata, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Muted)
                    }
                }
            }
        }
    }
}

@Composable
private fun SessionRow(s: UserSession) {
    val (label, color) = when (s.status) {
        "verified" -> "Verified" to MintDark
        "failed" -> "Failed" to Danger
        "expired" -> "Expired" to Muted
        "step_up_required" -> "Step-up" to Warn
        else -> "Pending" to Warn
    }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                label, color = color, fontSize = 11.sp, fontWeight = FontWeight.SemiBold,
                modifier = Modifier.background(color.copy(alpha = 0.12f), RoundedCornerShape(4.dp)).padding(horizontal = 6.dp, vertical = 2.dp),
            )
            Text(
                when (s.method) { "face" -> "Passkey"; "drawing" -> "Drawing"; else -> "No method yet" },
                fontSize = 13.sp, modifier = Modifier.weight(1f),
            )
            Text(shortDateTime(s.createdAt), color = Muted, fontSize = 11.sp)
        }
        Text(
            "user ${s.appUserId.take(8)}…  ·  ${s.attempts} failed attempt${if (s.attempts == 1) "" else "s"}",
            fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Muted,
        )
    }
}
