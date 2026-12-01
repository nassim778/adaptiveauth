package tn.isg.portal.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import tn.isg.portal.net.Drawing
import tn.isg.portal.net.StrokePoint

/** Holds the strokes being drawn. Raw strokes stay in memory only until they are submitted. */
@Stable
class DrawingPadState {
    val strokes = mutableStateListOf<SnapshotStateList<StrokePoint>>()
    val isEmpty: Boolean get() = strokes.isEmpty()
    fun snapshot(): Drawing = strokes.map { it.toList() }
    fun clear() = strokes.clear()
}

@Composable
fun DrawingPad(state: DrawingPadState, enabled: Boolean, modifier: Modifier = Modifier) {
    val ink = MaterialTheme.colorScheme.primary
    val shape = MaterialTheme.shapes.large
    Box(
        modifier
            .clip(shape)
            .background(Color(0xFFFAFCFE))
            .border(1.5.dp, Hairline, shape),
        contentAlignment = Alignment.Center,
    ) {
        if (state.isEmpty) {
            Text("Draw here", color = MaterialTheme.colorScheme.outline, style = MaterialTheme.typography.bodyLarge)
        }
        Canvas(
            Modifier
                .matchParentSize()
                .pointerInput(enabled) {
                    if (!enabled) return@pointerInput
                    fun point(o: Offset) = StrokePoint(o.x, o.y, System.currentTimeMillis())
                    detectDragGestures(
                        onDragStart = { start -> state.strokes.add(mutableStateListOf(point(start))) },
                        onDrag = { change, _ ->
                            change.consume()
                            state.strokes.lastOrNull()?.add(point(change.position))
                        },
                    )
                },
        ) {
            // Light dot grid helps redraw the same shape at the same size
            val step = 24.dp.toPx()
            var gx = step
            while (gx < size.width) {
                var gy = step
                while (gy < size.height) {
                    drawCircle(Color(0xFFD5DEE9), radius = 1.6.dp.toPx(), center = Offset(gx, gy))
                    gy += step
                }
                gx += step
            }
            for (stroke in state.strokes) {
                if (stroke.size < 2) continue
                val path = Path().apply {
                    moveTo(stroke[0].x, stroke[0].y)
                    for (i in 1 until stroke.size) lineTo(stroke[i].x, stroke[i].y)
                }
                drawPath(path, ink, style = Stroke(width = 6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
}
