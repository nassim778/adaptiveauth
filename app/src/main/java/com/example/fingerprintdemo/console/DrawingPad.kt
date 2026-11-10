package com.example.fingerprintdemo.console

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Line
import kotlin.math.hypot

data class StrokePoint(val x: Float, val y: Float)

class DrawingState {
    val strokes = mutableStateListOf<List<StrokePoint>>()
    val current = mutableStateListOf<StrokePoint>()

    fun snapshot(): List<List<StrokePoint>> {
        val all = strokes.map { it.toList() }.toMutableList()
        if (current.isNotEmpty()) all.add(current.toList())
        return all
    }

    fun clear() {
        strokes.clear()
        current.clear()
    }
}

fun drawingTooSimple(raw: List<List<StrokePoint>>): String? {
    val points = raw.flatten()
    if (points.size < 15) return "Too short — draw a longer pattern."
    var len = 0.0
    raw.forEach { stroke ->
        for (i in 1 until stroke.size) {
            len += hypot(
                (stroke[i].x - stroke[i - 1].x).toDouble(),
                (stroke[i].y - stroke[i - 1].y).toDouble(),
            )
        }
    }
    if (len < 50) return "Too small — use more of the pad."
    val xs = points.map { it.x }
    val ys = points.map { it.y }
    val w = (xs.maxOrNull() ?: 0f) - (xs.minOrNull() ?: 0f)
    val h = (ys.maxOrNull() ?: 0f) - (ys.minOrNull() ?: 0f)
    if (h > 0 && w / h > 7) return "Too flat — add curves, not a straight line."
    return null
}

@Composable
fun rememberDrawingState(): DrawingState = remember { DrawingState() }

@Composable
fun DrawingPad(state: DrawingState, modifier: Modifier = Modifier) {
    Box(
        modifier
            .fillMaxWidth()
            .height(180.dp)
            .background(CodeBg, RoundedCornerShape(12.dp))
            .border(1.dp, Line, RoundedCornerShape(12.dp))
            .pointerInput(state) {
                detectDragGestures(
                    onDragStart = { offset ->
                        state.current.clear()
                        state.current.add(StrokePoint(offset.x, offset.y))
                    },
                    onDragEnd = {
                        if (state.current.isNotEmpty()) {
                            state.strokes.add(state.current.toList())
                            state.current.clear()
                        }
                    },
                    onDragCancel = { state.current.clear() },
                    onDrag = { change, _ ->
                        change.consume()
                        state.current.add(StrokePoint(change.position.x, change.position.y))
                    },
                )
            },
    ) {
        Canvas(Modifier.matchParentSize()) {
            val stroke = Stroke(width = 6f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            fun drawStroke(points: List<StrokePoint>) {
                if (points.size < 2) return
                val path = Path().apply {
                    moveTo(points.first().x, points.first().y)
                    points.drop(1).forEach { lineTo(it.x, it.y) }
                }
                drawPath(path, color = Ink, style = stroke)
            }
            state.strokes.forEach { drawStroke(it) }
            drawStroke(state.current)
            if (state.strokes.isEmpty() && state.current.size == 1) {
                val p = state.current.first()
                drawCircle(Color(0xFF111111), 3f, Offset(p.x, p.y))
            }
        }
    }
}
