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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.console.ConsoleCard
import com.example.fingerprintdemo.console.ConsoleUiState
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun ActivityScreen(state: ConsoleUiState, onRefresh: () -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = "Activity",
            lede = "Live sessions and audit events for the selected Android app.",
        )
        ConsoleCard {
            Text("Sessions", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            PrimaryButton("Refresh", onClick = onRefresh)
            if (state.sessions.isEmpty()) {
                Text("No Android sessions yet.", color = Muted, fontSize = 13.sp)
            } else {
                state.sessions.take(20).forEach { session ->
                    Text(
                        "${session.status}  ·  ${session.method}  ·  ${session.attempts}/3",
                        fontWeight = FontWeight.Medium,
                        fontSize = 13.sp,
                    )
                    Text(
                        "${session.appUserId}  ${session.id.take(8)}…",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        color = Muted,
                    )
                }
            }
        }
        ConsoleCard {
            Text("Audit trail", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            if (state.audit.isEmpty()) {
                Text("No audit events yet.", color = Muted, fontSize = 13.sp)
            } else {
                state.audit.take(20).forEach { event ->
                    Text(event.event, fontWeight = FontWeight.Medium, fontSize = 13.sp)
                    Text(event.metadata, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Muted)
                }
            }
        }
    }
}
