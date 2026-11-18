package tn.isg.portal.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import tn.isg.portal.SignInCheck
import tn.isg.portal.UiState
import tn.isg.portal.net.PortalData
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun PortalScreen(state: UiState, onRefresh: () -> Unit, onLogout: () -> Unit, onDismissCheck: () -> Unit) {
    val data = state.portal ?: return
    var tab by rememberSaveable { mutableIntStateOf(0) }

    Column(Modifier.fillMaxSize()) {
        Column(
            Modifier
                .fillMaxWidth()
                .background(IsgNavy)
                .padding(start = 20.dp, end = 8.dp, top = 16.dp, bottom = 12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Hello, ${data.student.name.substringBefore(' ')}", color = Color.White,
                        style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                    Text("${data.student.program} · ${data.student.year} · ${data.student.id}",
                        color = Color.White.copy(alpha = 0.8f), style = MaterialTheme.typography.bodySmall)
                }
                TextButton(onClick = onRefresh, enabled = !state.busy) { Text("Refresh", color = IsgGold) }
                TextButton(onClick = onLogout) { Text("Log out", color = Color.White) }
            }
        }
        TabRow(selectedTabIndex = tab) {
            listOf("Grades", "Timetable", "News").forEachIndexed { i, title ->
                Tab(selected = tab == i, onClick = { tab = i }, text = { Text(title) })
            }
        }
        state.error?.let { Banner(it, error = true, modifier = Modifier.padding(16.dp)) }
        state.lastCheck?.let { SignInCheckCard(it, onDismissCheck) }
        when (tab) {
            0 -> GradesTab(data)
            1 -> TimetableTab(data)
            else -> NewsTab(data)
        }
    }
}

/** Explains what AdaptiveAuth decided for this sign-in (useful in demos). */
@Composable
private fun SignInCheckCard(check: SignInCheck, onDismiss: () -> Unit) {
    val distance = check.distanceKm?.let { String.format(Locale.US, "%,d km", it.roundToInt()) }
    val method = when (check.method) {
        "face" -> "fingerprint / face"
        "drawing" -> "your drawing"
        else -> null
    }
    val (title, body, container) = when (check.outcome) {
        SignInCheck.Outcome.Allowed -> Triple(
            "Signed in without a second step",
            (distance?.let { "You're $it from your usual place, inside the allowed area." }
                ?: "You signed in from your usual place."),
            Color(0xFFE3F4EC),
        )
        SignInCheck.Outcome.NewPlace -> Triple(
            "New place, so we checked it's you",
            (distance?.let { "This sign-in was $it from your usual place" } ?: "Your location couldn't be confirmed") +
                (method?.let { ", so you confirmed with $it." } ?: "."),
            Color(0xFFFFF0C2),
        )
        SignInCheck.Outcome.FirstSignIn -> Triple(
            "Second factor set up",
            "First sign-in" + (method?.let { ": from now on, signing in from a new place asks for $it." } ?: "."),
            Color(0xFFD6E4F5),
        )
    }
    Card(
        colors = CardDefaults.cardColors(containerColor = container),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 12.dp),
    ) {
        Row(Modifier.padding(start = 14.dp, top = 12.dp, bottom = 12.dp, end = 4.dp), verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text("SIGN-IN CHECK · ${check.place.uppercase(Locale.ROOT)}", style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFF3B4A5C), fontWeight = FontWeight.SemiBold)
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = Color(0xFF0B1F33))
                Text(body, style = MaterialTheme.typography.bodySmall, color = Color(0xFF26384A))
            }
            TextButton(onClick = onDismiss) { Text("OK", color = IsgNavy) }
        }
    }
}

@Composable
private fun SectionList(content: androidx.compose.foundation.lazy.LazyListScope.() -> Unit) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

@Composable
private fun InfoCard(content: @Composable () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = Modifier.fillMaxWidth(),
    ) { Column(Modifier.padding(16.dp)) { content() } }
}

private fun fmt(v: Double) = String.format(Locale.US, "%.2f", v)

@Composable
private fun GradesTab(data: PortalData) = SectionList {
    item {
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Semester average", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                Text(data.average?.let { "${fmt(it)} / 20" } ?: "—",
                    style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            }
        }
    }
    if (data.grades.isEmpty()) {
        item {
            Text("No grades published yet. They'll appear here after your first exams.",
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.outline,
                modifier = Modifier.padding(8.dp))
        }
    }
    items(data.grades) { g ->
        InfoCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(g.course, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                    Text("Coefficient ${g.coefficient}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.outline)
                }
                val passed = g.grade >= 10
                Text(
                    fmt(g.grade),
                    fontWeight = FontWeight.Bold,
                    color = if (passed) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                    modifier = Modifier
                        .background(
                            if (passed) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.errorContainer,
                            RoundedCornerShape(8.dp),
                        )
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                )
            }
        }
    }
}

@Composable
private fun TimetableTab(data: PortalData) = SectionList {
    val byDay = data.timetable.groupBy { it.day }
    byDay.forEach { (day, lessons) ->
        item { Text(day, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary,
            fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp)) }
        items(lessons) { l ->
            InfoCard {
                Text(l.course, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                Text("${l.time} · ${l.room}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.outline)
            }
        }
    }
}

@Composable
private fun NewsTab(data: PortalData) = SectionList {
    items(data.announcements) { a ->
        InfoCard {
            Text(a.date, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.outline)
            Text(a.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 2.dp))
            Text(a.body, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
        }
    }
}
