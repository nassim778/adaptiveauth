package tn.isg.portal.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import tn.isg.portal.SignInCheck
import tn.isg.portal.UiState
import tn.isg.portal.net.PortalData
import java.util.Locale
import kotlin.math.roundToInt

private val TABS = listOf("Grades", "Timetable", "News")

@Composable
fun PortalScreen(state: UiState, onRefresh: () -> Unit, onLogout: () -> Unit, onDismissCheck: () -> Unit) {
    val data = state.portal ?: return
    var tab by rememberSaveable { mutableIntStateOf(0) }

    Column(Modifier.fillMaxSize()) {
        PortalHeader(data, busy = state.busy, onRefresh = onRefresh, onLogout = onLogout)
        Segmented(TABS, tab, onSelect = { tab = it }, modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 14.dp))
        state.error?.let { Banner(it, error = true, modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp)) }
        state.lastCheck?.let { SignInCheckCard(it, onDismissCheck) }
        when (tab) {
            0 -> GradesTab(data)
            1 -> TimetableTab(data)
            else -> NewsTab(data)
        }
    }
}

@Composable
private fun PortalHeader(data: PortalData, busy: Boolean, onRefresh: () -> Unit, onLogout: () -> Unit) {
    val student = data.student
    val initials = student.name.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }
    val passed = data.grades.count { it.grade >= 10 }
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(bottomStart = 28.dp, bottomEnd = 28.dp))
            .background(HeaderBrush),
    ) {
        Box(Modifier.size(170.dp).offset(x = 240.dp, y = (-70).dp).background(Color.White.copy(alpha = 0.06f), CircleShape))
        Column(Modifier.padding(start = 20.dp, end = 8.dp, top = 16.dp, bottom = 20.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(52.dp).background(IsgGold, CircleShape).border(3.dp, Color.White.copy(alpha = 0.35f), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(initials, color = IsgNavyDeep, fontWeight = FontWeight.Black, fontSize = 18.sp)
                }
                Column(Modifier.weight(1f).padding(start = 14.dp)) {
                    Text(
                        "Hello, ${student.name.substringBefore(' ')}",
                        color = Color.White,
                        style = MaterialTheme.typography.titleLarge,
                    )
                    Text(
                        "${student.program} · ${student.year}",
                        color = Color.White.copy(alpha = 0.78f),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                IconButton(onClick = onRefresh, enabled = !busy) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Refresh", tint = if (busy) Color.White.copy(alpha = 0.4f) else IsgGold)
                }
                IconButton(onClick = onLogout) {
                    Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = "Log out", tint = Color.White)
                }
            }
            Row(
                Modifier.padding(top = 18.dp, end = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Stat("Average", data.average?.let { fmt(it) } ?: "—", "/20", Modifier.weight(1f))
                Stat("Courses", data.grades.size.toString(), null, Modifier.weight(1f))
                Stat("Passed", "$passed", "/${data.grades.size}", Modifier.weight(1f))
            }
            Text(
                "Student ID ${student.id}",
                color = Color.White.copy(alpha = 0.6f),
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(top = 12.dp),
            )
        }
    }
}

@Composable
private fun Stat(label: String, value: String, suffix: String?, modifier: Modifier = Modifier) {
    Column(
        modifier
            .background(Color.White.copy(alpha = 0.10f), MaterialTheme.shapes.medium)
            .border(1.dp, Color.White.copy(alpha = 0.14f), MaterialTheme.shapes.medium)
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Text(label.uppercase(Locale.ROOT), color = Color.White.copy(alpha = 0.7f), style = MaterialTheme.typography.labelSmall)
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)) { append(value) }
                suffix?.let { withStyle(SpanStyle(color = Color.White.copy(alpha = 0.65f), fontSize = 11.sp)) { append(" $it") } }
            },
            maxLines = 1,
            softWrap = false,
        )
    }
}

/** Pill-shaped tab switcher. */
@Composable
private fun Segmented(options: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .background(Color(0xFFE6ECF3), CircleShape)
            .padding(4.dp),
    ) {
        options.forEachIndexed { i, label ->
            val on = i == selected
            Box(
                Modifier
                    .weight(1f)
                    .clip(CircleShape)
                    .background(if (on) Color.White else Color.Transparent)
                    .clickable(role = Role.Tab) { onSelect(i) }
                    .padding(vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    label,
                    style = MaterialTheme.typography.titleSmall,
                    color = if (on) IsgNavy else InkSoft,
                    fontWeight = if (on) FontWeight.Bold else FontWeight.Medium,
                )
            }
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
    data class Look(val title: String, val body: String, val bg: Color, val accent: Color, val icon: ImageVector)
    val look = when (check.outcome) {
        SignInCheck.Outcome.Allowed -> Look(
            "Signed in without a second step",
            distance?.let { "You're $it from your usual place, inside the allowed area." } ?: "You signed in from your usual place.",
            SuccessSoft, Success, Icons.Filled.CheckCircle,
        )
        SignInCheck.Outcome.NewPlace -> Look(
            "New place, so we checked it's you",
            (distance?.let { "This sign-in was $it from your usual place" } ?: "Your location couldn't be confirmed") +
                (method?.let { ", so you confirmed with $it." } ?: "."),
            IsgGoldSoft, Color(0xFF8A6A00), Icons.Filled.LocationOn,
        )
        SignInCheck.Outcome.FirstSignIn -> Look(
            "Second factor set up",
            "First sign-in" + (method?.let { ": from now on, signing in from a new place asks for $it." } ?: "."),
            MaterialTheme.colorScheme.primaryContainer, IsgNavy, Icons.Filled.Lock,
        )
    }
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, top = 12.dp)
            .background(look.bg, MaterialTheme.shapes.large)
            .padding(start = 14.dp, top = 12.dp, bottom = 12.dp, end = 2.dp),
        verticalAlignment = Alignment.Top,
    ) {
        IconTile(look.icon, tint = Color.White, background = look.accent, size = 36)
        Column(Modifier.weight(1f).padding(start = 12.dp)) {
            Text("SIGN-IN CHECK · ${check.place.uppercase(Locale.ROOT)}", style = MaterialTheme.typography.labelSmall, color = InkSoft)
            Text(look.title, style = MaterialTheme.typography.titleSmall, color = Ink, modifier = Modifier.padding(top = 2.dp))
            Text(look.body, style = MaterialTheme.typography.bodySmall, color = Color(0xFF26384A), modifier = Modifier.padding(top = 2.dp))
        }
        IconButton(onClick = onDismiss) { Icon(Icons.Filled.Close, contentDescription = "Dismiss", tint = InkSoft) }
    }
}

@Composable
private fun SectionList(content: LazyListScope.() -> Unit) {
    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

private fun fmt(v: Double) = String.format(Locale.US, "%.2f", v)

@Composable
private fun GradesTab(data: PortalData) = SectionList {
    if (data.grades.isEmpty()) {
        item { EmptyState(Icons.Filled.Star, "No grades published yet. They'll appear here after your first exams.") }
    }
    items(data.grades) { g ->
        val passed = g.grade >= 10
        val accent = if (passed) Success else Danger
        SoftCard(padding = 16) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(g.course, style = MaterialTheme.typography.titleMedium, color = Ink)
                    Text(
                        "Coefficient ${g.coefficient} · ${if (passed) "Passed" else "Not passed"}",
                        style = MaterialTheme.typography.bodySmall,
                        color = InkSoft,
                    )
                }
                Text(
                    fmt(g.grade),
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                    color = accent,
                    modifier = Modifier
                        .background(if (passed) SuccessSoft else DangerSoft, MaterialTheme.shapes.small)
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
            LinearProgressIndicator(
                progress = { (g.grade / 20.0).toFloat().coerceIn(0f, 1f) },
                color = accent,
                trackColor = Color(0xFFEDF1F6),
                strokeCap = StrokeCap.Round,
                drawStopIndicator = {},
                gapSize = 0.dp,
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp).height(6.dp),
            )
        }
    }
}

@Composable
private fun TimetableTab(data: PortalData) = SectionList {
    val byDay = data.timetable.groupBy { it.day }
    if (byDay.isEmpty()) item { EmptyState(Icons.Filled.DateRange, "No classes scheduled.") }
    byDay.forEach { (day, lessons) ->
        item {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)) {
                Box(Modifier.size(8.dp).background(IsgGold, CircleShape))
                Text(day, style = MaterialTheme.typography.titleSmall, color = IsgNavy, modifier = Modifier.padding(start = 8.dp))
            }
        }
        items(lessons) { l ->
            SoftCard(padding = 0) {
                Row(Modifier.height(androidx.compose.foundation.layout.IntrinsicSize.Min)) {
                    Column(
                        Modifier
                            .width(92.dp)
                            .fillMaxHeight()
                            .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(topStart = 20.dp, bottomStart = 20.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(l.time, style = MaterialTheme.typography.bodySmall, color = IsgNavy, fontWeight = FontWeight.SemiBold,
                            textAlign = TextAlign.Center)
                    }
                    Column(Modifier.weight(1f).padding(14.dp)) {
                        Text(l.course, style = MaterialTheme.typography.titleMedium, color = Ink)
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                            Icon(Icons.Filled.LocationOn, contentDescription = null, tint = InkSoft, modifier = Modifier.size(14.dp))
                            Text(l.room, style = MaterialTheme.typography.bodySmall, color = InkSoft, modifier = Modifier.padding(start = 4.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NewsTab(data: PortalData) = SectionList {
    if (data.announcements.isEmpty()) item { EmptyState(Icons.Filled.Notifications, "No announcements right now.") }
    items(data.announcements) { a ->
        SoftCard(padding = 0) {
            Row(Modifier.height(androidx.compose.foundation.layout.IntrinsicSize.Min)) {
                Box(Modifier.width(5.dp).fillMaxHeight().background(IsgGold, RoundedCornerShape(topStart = 20.dp, bottomStart = 20.dp)))
                Column(Modifier.padding(16.dp)) {
                    Text(
                        a.date,
                        style = MaterialTheme.typography.labelSmall,
                        color = IsgNavy,
                        modifier = Modifier.background(MaterialTheme.colorScheme.primaryContainer, CircleShape)
                            .padding(horizontal = 10.dp, vertical = 3.dp),
                    )
                    Text(a.title, style = MaterialTheme.typography.titleMedium, color = Ink, modifier = Modifier.padding(top = 8.dp))
                    Text(a.body, style = MaterialTheme.typography.bodyMedium, color = InkSoft, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}

@Composable
private fun EmptyState(icon: ImageVector, text: String) {
    Column(
        Modifier.fillMaxWidth().padding(vertical = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        IconTile(icon, size = 56)
        Text(text, style = MaterialTheme.typography.bodyMedium, color = InkSoft, textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 12.dp, start = 24.dp, end = 24.dp))
    }
}
