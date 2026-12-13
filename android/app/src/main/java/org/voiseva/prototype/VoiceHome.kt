package org.voiseva.prototype

import android.graphics.Paint
import android.graphics.Path
import android.graphics.PathMeasure
import android.graphics.RadialGradient
import android.graphics.Shader
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import kotlin.math.min
import kotlin.random.Random

private val orange = Color(0xFFFE6B26)
private val rust = Color(0xFFA43708)
private val ink = Color(0xFF2C2123)
private val beige = Color(0xFFF5EDE2)

// Natural Earth 1:10m India point-of-view polygons, simplified for the phone display.
private fun indiaPath(data: JSONArray) = Path().apply {
    for (ring in 0 until data.length()) {
        val points = data.getJSONArray(ring)
        for (index in 0 until points.length()) {
            val point = points.getJSONArray(index)
            val x = point.getDouble(0).toFloat() - 83f
            val y = (22f - point.getDouble(1).toFloat()) * 1.06f
            if (index == 0) moveTo(x, y) else lineTo(x, y)
        }
        close()
    }
}

@Composable
private fun IndiaMap(modifier: Modifier, journey: Journey?, progress: Float) {
    val context = LocalContext.current
    val outline = remember {
        context.assets.open("india.json").bufferedReader().use { indiaPath(JSONArray(it.readText())) }
    }
    val stars = remember {
        val random = Random(61)
        List(4800) { Offset(random.nextFloat() * 30 - 15, random.nextFloat() * 32 - 16) }
    }
    val paint = remember { Paint(Paint.ANTI_ALIAS_FLAG) }
    Canvas(modifier) {
        val canvas = drawContext.canvas.nativeCanvas
        val scale = min(size.width / 33f, size.height / 34f)
        fun City.point() = Offset(lon - 83f, (22f - lat) * 1.06f)
        val points = journey?.points.orEmpty()
        val start = points.firstOrNull()?.point() ?: Offset.Zero
        val end = points.lastOrNull()?.point() ?: start
        val focus = (start + end) / 2f
        val zoom = 1f + progress * if (points.isEmpty()) .14f else min(.85f, 24f / ((end - start).getDistance() + 1f))
        canvas.save()
        canvas.translate(center.x, center.y)
        canvas.scale(scale * zoom, scale * zoom)
        canvas.translate(-focus.x * progress, -focus.y * progress)
        paint.style = Paint.Style.FILL
        paint.shader = RadialGradient(-3f, -3f, 21f, 0xFFF5D8B8.toInt(), 0xFFE1B48B.toInt(), Shader.TileMode.CLAMP)
        canvas.drawPath(outline, paint)
        paint.shader = null
        canvas.save()
        canvas.clipPath(outline)
        paint.color = 0x65835739
        for (star in stars) canvas.drawCircle(star.x, star.y, .041f, paint)
        canvas.restore()
        paint.style = Paint.Style.STROKE
        for (width in listOf(.52f, .24f, .075f)) {
            paint.strokeWidth = width
            paint.color = if (width < .1f) 0xFF945F40.toInt() else 0x16945F40
            canvas.drawPath(outline, paint)
        }
        paint.style = Paint.Style.FILL
        for (city in cities) {
            val pt = city.point()
            val highlight = city in points
            val r = if (highlight) 1.7f else .85f
            paint.shader = RadialGradient(pt.x, pt.y, r, 0xD9FE6B26.toInt(), 0x00FE6B26, Shader.TileMode.CLAMP)
            canvas.drawCircle(pt.x, pt.y, r, paint)
            paint.shader = null
            paint.color = ink.toArgb()
            canvas.drawCircle(pt.x, pt.y, if (highlight) .24f else .12f, paint)
        }
        if (journey != null && points.isNotEmpty()) {
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = .14f
            paint.color = rust.toArgb()
            if (points.size == 2 && journey.service != Service.HOSPITAL) {
                val path = Path().apply {
                    moveTo(start.x, start.y)
                    when (journey.service) {
                        Service.FLIGHT -> quadTo(focus.x - 4f, focus.y - 3f, end.x, end.y)
                        Service.TRAIN -> { lineTo(start.x, focus.y); lineTo(end.x, end.y) }
                        else -> cubicTo(focus.x + 2f, start.y, focus.x - 2f, end.y, end.x, end.y)
                    }
                }
                val measure = PathMeasure(path, false)
                val length = measure.length * (progress * 1.35f).coerceAtMost(1f)
                val segment = Path()
                measure.getSegment(0f, length, segment, true)
                if (journey.service == Service.TRAIN) paint.pathEffect = android.graphics.DashPathEffect(floatArrayOf(.4f, .25f), 0f)
                canvas.drawPath(segment, paint)
                paint.pathEffect = null
                val position = FloatArray(2)
                measure.getPosTan(length, position, null)
                paint.style = Paint.Style.FILL
                canvas.drawCircle(position[0], position[1], .28f, paint)
            } else {
                canvas.drawCircle(end.x, end.y, .48f + progress * 1.6f, paint)
                if (journey.service == Service.HOSPITAL) {
                    paint.strokeWidth = .3f
                    canvas.drawLine(end.x - .6f, end.y, end.x + .6f, end.y, paint)
                    canvas.drawLine(end.x, end.y - .6f, end.x, end.y + .6f, paint)
                }
            }
        }
        canvas.restore()
    }
}

@Composable
internal fun VoiceHome(
    journey: Journey?, listening: Boolean, hindi: Boolean, message: String, busy: Boolean,
    onSpeak: () -> Unit, onLanguage: () -> Unit,
    onSubmit: (String) -> Unit, onFinish: () -> Unit,
) {
    val progress = remember { Animatable(0f) }
    val finish by rememberUpdatedState(onFinish)
    LaunchedEffect(journey) {
        progress.snapTo(0f)
        if (journey != null) {
            progress.animateTo(1f, tween(1750))
            finish()
        }
    }
    var query by remember { mutableStateOf("") }
    var typing by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    BackHandler(enabled = typing) { typing = false }
    LaunchedEffect(listening, journey) {
        if (listening || journey != null) typing = false
    }
    val pulse = rememberInfiniteTransition(label = "Microphone").animateFloat(
        .78f, 1f, infiniteRepeatable(tween(if (listening) 410 else 1500), RepeatMode.Reverse), label = "Glow",
    )
    val active = journey == null && !listening && !busy
    val scheme = lightColorScheme(primary = rust, surface = beige, onSurface = ink, onSurfaceVariant = ink)
    MaterialTheme(colorScheme = scheme) {
        Column(Modifier.fillMaxSize().graphicsLayer {
            alpha = ((1f - progress.value) * 6f).coerceIn(0f, 1f)
        }.background(beige)
            .windowInsetsPadding(WindowInsets.safeDrawing).imePadding().padding(horizontal = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.voiseva_wordmark), contentDescription = "VoiSeva",
                    modifier = Modifier.weight(1f).height(54.dp), alignment = Alignment.CenterStart)
                TextButton(onClick = onLanguage, enabled = active) { Text(if (hindi) "English" else "हिन्दी") }
            }
            IndiaMap(Modifier.weight(1f).fillMaxWidth(), journey, progress.value)
            val heading = when {
                journey != null -> if (hindi) "${journey.provider} खोल रहे हैं" else "Opening ${journey.provider}"
                listening -> if (hindi) "सुन रहा हूँ…" else "Listening…"
                else -> if (hindi) "कैसे मदद करूँ?" else "How can I help?"
            }
            Text(heading, color = ink, fontSize = 27.sp, fontWeight = FontWeight.SemiBold)
            val caption = journey?.let { it.points.joinToString("  →  ") { city -> city.name }.ifBlank { it.service.title } }
                ?: message.ifBlank { if (hindi) "बोलने के लिए माइक दबाएँ" else "Tap the mic and tell me what you need" }
            Text(caption, color = Color(0xFF68514A), fontSize = 14.sp, textAlign = TextAlign.Center, maxLines = 5)
            if (typing) {
                fun submit() {
                    if (query.isBlank() || !active) return
                    typing = false
                    onSubmit(query.trim())
                    query = ""
                }
                OutlinedTextField(query, { query = it },
                    modifier = Modifier.fillMaxWidth().padding(vertical = 14.dp).focusRequester(focus),
                    enabled = active, shape = RoundedCornerShape(26.dp), singleLine = true,
                    placeholder = { Text(if (hindi) "यहाँ लिखें" else "Type a booking request") },
                    leadingIcon = {
                        IconButton(onClick = { typing = false }, modifier = Modifier.semantics {
                            contentDescription = if (hindi) "बंद करें" else "Close keyboard"
                        }) { Text("×", fontSize = 24.sp) }
                    },
                    trailingIcon = { TextButton(onClick = { submit() }) { Text("→", fontSize = 24.sp) } },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { submit() }))
                LaunchedEffect(Unit) { focus.requestFocus() }
            } else Box(Modifier.fillMaxWidth().padding(bottom = 18.dp), contentAlignment = Alignment.Center) {
                Canvas(Modifier.size(114.dp).clip(CircleShape).clickable(enabled = journey == null, onClick = onSpeak)
                    .semantics { contentDescription = if (listening) "Stop listening" else "Speak" }) {
                    val radius = size.minDimension / 2
                    drawCircle(Brush.radialGradient(listOf(orange.copy(alpha = .55f), Color.Transparent)), radius * pulse.value)
                    drawCircle(orange.copy(alpha = .5f), radius * pulse.value * .9f, style = Stroke(1.dp.toPx()))
                    drawCircle(orange, radius * .63f)
                    val stroke = 2.6.dp.toPx()
                    listOf(7, 15, 26, 18, 9).forEachIndexed { i, height ->
                        val x = center.x + (i - 2) * 6.dp.toPx()
                        val h = height.dp.toPx() / 2 * if (listening) pulse.value * 1.3f else 1f
                        drawLine(ink, Offset(x, center.y - h), Offset(x, center.y + h), stroke, StrokeCap.Round)
                    }
                }
                if (active) IconButton(
                    onClick = { typing = true },
                    modifier = Modifier.align(Alignment.CenterEnd).semantics {
                        contentDescription = if (hindi) "कीबोर्ड खोलें" else "Type a request"
                    },
                ) {
                    Canvas(Modifier.size(26.dp, 18.dp)) {
                        drawRoundRect(ink, cornerRadius = CornerRadius(3.dp.toPx()), style = Stroke(1.6.dp.toPx()))
                        for (row in 0..1) {
                            for (col in 0..5) {
                                drawCircle(ink, 1.dp.toPx(), Offset((3 + 4 * col).dp.toPx(), (5 + 4 * row).dp.toPx()))
                            }
                        }
                        drawRect(ink, Offset(7.dp.toPx(), 12.dp.toPx()), Size(12.dp.toPx(), 2.dp.toPx()))
                    }
                }
            }
        }
    }
}
