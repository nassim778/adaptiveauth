package tn.isg.portal.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val HeaderShape = RoundedCornerShape(bottomStart = 28.dp, bottomEnd = 28.dp)

/** Gradient header with the ISG badge, used at the top of the sign-in screens. */
@Composable
fun BrandHeader(title: String, subtitle: String) {
    Box(
        Modifier
            .fillMaxWidth()
            .clip(HeaderShape)
            .background(HeaderBrush),
    ) {
        // Soft decorative circles
        Box(Modifier.size(180.dp).offset(x = 250.dp, y = (-60).dp).background(Color.White.copy(alpha = 0.06f), CircleShape))
        Box(Modifier.size(110.dp).offset(x = 300.dp, y = 90.dp).background(IsgGold.copy(alpha = 0.10f), CircleShape))

        Column(Modifier.padding(start = 24.dp, end = 24.dp, top = 28.dp, bottom = 30.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IsgBadge()
                Column(Modifier.padding(start = 12.dp)) {
                    Text("ISG Tunis", color = Color.White, style = MaterialTheme.typography.titleMedium)
                    Text("Student Portal", color = Color.White.copy(alpha = 0.7f), style = MaterialTheme.typography.bodySmall)
                }
            }
            Text(
                title,
                color = Color.White,
                style = MaterialTheme.typography.headlineMedium,
                modifier = Modifier.padding(top = 26.dp),
            )
            Text(
                subtitle,
                color = Color.White.copy(alpha = 0.82f),
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.padding(top = 6.dp),
            )
            SecuredChip(Modifier.padding(top = 16.dp))
        }
    }
}

@Composable
fun IsgBadge(size: Int = 44) {
    Box(
        Modifier
            .size(size.dp)
            .shadow(6.dp, RoundedCornerShape(12.dp))
            .background(IsgGold, RoundedCornerShape(12.dp)),
        contentAlignment = Alignment.Center,
    ) {
        Text("ISG", color = IsgNavyDeep, fontWeight = FontWeight.Black, fontSize = (size / 3).sp)
    }
}

/** Small "Protected by AdaptiveAuth" pill. */
@Composable
fun SecuredChip(modifier: Modifier = Modifier) {
    Row(
        modifier
            .background(Color.White.copy(alpha = 0.12f), CircleShape)
            .border(1.dp, Color.White.copy(alpha = 0.18f), CircleShape)
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Filled.Lock, contentDescription = null, tint = IsgGold, modifier = Modifier.size(14.dp))
        Text(
            "Protected by AdaptiveAuth",
            color = Color.White,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.padding(start = 6.dp),
        )
    }
}

@Composable
fun Banner(text: String, error: Boolean, modifier: Modifier = Modifier) {
    val bg = if (error) DangerSoft else IsgGoldSoft
    val fg = if (error) Color(0xFF8C1D18) else Color(0xFF4A3800)
    val icon: ImageVector = if (error) Icons.Filled.Warning else Icons.Filled.Info
    Row(
        modifier
            .fillMaxWidth()
            .background(bg, MaterialTheme.shapes.medium)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(icon, contentDescription = if (error) "Error" else "Info", tint = fg, modifier = Modifier.size(20.dp))
        Text(text, color = fg, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(start = 10.dp))
    }
}

/** White rounded card with a hairline border and a soft shadow. */
@Composable
fun SoftCard(modifier: Modifier = Modifier, padding: Int = 16, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .shadow(2.dp, MaterialTheme.shapes.large, ambientColor = IsgNavy.copy(alpha = 0.08f), spotColor = IsgNavy.copy(alpha = 0.10f))
            .background(Color.White, MaterialTheme.shapes.large)
            .border(1.dp, Hairline, MaterialTheme.shapes.large)
            .padding(padding.dp),
        content = content,
    )
}

/** Full-width primary action with a built-in loading state. */
@Composable
fun MainButton(text: String, busy: Boolean, enabled: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Button(
        onClick = onClick,
        enabled = enabled && !busy,
        shape = MaterialTheme.shapes.medium,
        colors = ButtonDefaults.buttonColors(containerColor = IsgNavy, disabledContainerColor = IsgNavy.copy(alpha = 0.35f),
            disabledContentColor = Color.White.copy(alpha = 0.9f)),
        elevation = ButtonDefaults.buttonElevation(defaultElevation = 2.dp),
        modifier = modifier.fillMaxWidth().height(54.dp),
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = Color.White)
        else Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

/** Round tinted tile holding an icon. */
@Composable
fun IconTile(icon: ImageVector, tint: Color = IsgNavy, background: Color = MaterialTheme.colorScheme.primaryContainer, size: Int = 48) {
    Box(
        Modifier.size(size.dp).background(background, RoundedCornerShape((size / 3).dp)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size((size / 2).dp))
    }
}

@Composable
fun StepDots(done: Int, total: Int) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        repeat(total) { i ->
            val color = when {
                i < done -> IsgNavy
                i == done -> IsgGold
                else -> Hairline
            }
            Box(Modifier.height(8.dp).width(if (i == done) 28.dp else 16.dp).background(color, CircleShape))
        }
    }
}
