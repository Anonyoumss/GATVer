package com.anonyoumss.gatver.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.stats.*
import kotlinx.coroutines.delay
import java.time.LocalDate

private enum class Period { DAY, WEEK, MONTH, ALL }
private enum class ViewMode { TREND, BARS, DONUT }

private fun inPeriod(dateISO: String, p: Period): Boolean {
    if (p == Period.ALL) return true
    return try {
        val d = LocalDate.parse(dateISO.take(10))
        val today = LocalDate.now()
        when (p) {
            Period.DAY -> d == today
            Period.WEEK -> !d.isBefore(today.minusDays(6))
            Period.MONTH -> !d.isBefore(today.minusDays(29))
            else -> true
        }
    } catch (e: Exception) { true }
}

@Composable
fun StatsScreen(app: GatAppState) {
    var period by remember { mutableStateOf(Period.ALL) }
    var view by remember { mutableStateOf(ViewMode.TREND) }

    val filteredAttempts = remember(app.attempts, period) {
        app.attempts.filter { inPeriod(it.completedAt, period) }
    }
    val totalQ = filteredAttempts.sumOf { it.totalQuestions }
    val totalCorrect = filteredAttempts.sumOf { it.correctCount }
    val acc = if (totalQ > 0) Math.round(totalCorrect * 100f / totalQ) else 0
    val timeSec = filteredAttempts.sumOf { it.durationSeconds }
    val mistakesInPeriod = remember(app.mistakes, filteredAttempts) {
        val qids = filteredAttempts.flatMap { it.answers.keys }.toSet()
        app.mistakes.values.count { it.questionId in qids && inPeriod(it.lastMissedAt, period) }
    }

    val moduleStats = remember(app.attempts, app.mistakes) { computeModuleStats(app.attempts, app.mistakes) }
    val readiness = remember(moduleStats) { computeReadiness(moduleStats) }
    val typeStats = remember(app.attempts, app.mistakes) { computeTypeStats(app.attempts, app.mistakes) }
    val trend = remember(filteredAttempts) { computeTrend(filteredAttempts.take(20)) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            RevealItem(0) {
            Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Statistics", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f))
            }
            // period + view toggles
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Period.entries.forEach { p ->
                    FilterChip(selected = period == p, onClick = { period = p },
                        label = { Text(when (p) {
                            Period.DAY -> "Day"; Period.WEEK -> "Week"; Period.MONTH -> "Month"; Period.ALL -> "All Time"
                        }) })
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ViewMode.entries.forEach { v ->
                    FilterChip(selected = view == v, onClick = { view = v },
                        label = { Text(when (v) {
                            ViewMode.TREND -> "Trend"; ViewMode.BARS -> "Bars"; ViewMode.DONUT -> "Donut"
                        }) })
                }
            }
            }
            }
        }

        item {
            RevealItem(1) {
            Column {
            // summary cards
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("${filteredAttempts.size}", "tests", Modifier.weight(1f))
                StatCard("$totalQ", "questions", Modifier.weight(1f))
                StatCard("$acc%", "accuracy", Modifier.weight(1f))
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard(formatDuration(timeSec), "study time", Modifier.weight(1f))
                StatCard("$mistakesInPeriod", "mistakes", Modifier.weight(1f))
                StatCard("${app.profile?.streakDays ?: 0}", "day streak", Modifier.weight(1f))
            }
            }
            }
        }

        item {
            RevealItem(2) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Exam Readiness", style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                        Text("${readiness.score}", style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text("${readiness.label} · ${readiness.attemptedModules}/${readiness.totalModules} modules attempted",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (readiness.weakest.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            readiness.weakest.take(3).forEach { w ->
                                AssistChip(onClick = {}, label = {
                                    Text("Focus M${w.moduleNumber}", style = MaterialTheme.typography.labelSmall)
                                })
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    LinearProgressIndicator(
                        progress = { readiness.score / 100f },
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                    )
                }
            }
            }
        }

        // 7-day activity strip
        item {
            RevealItem(3) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                Column(Modifier.padding(14.dp)) {
                    Text("Last 7 Days", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        (6 downTo 0).forEach { offset ->
                            val day = LocalDate.now().minusDays(offset.toLong())
                            val count = app.attempts.filter {
                                it.completedAt.take(10) == day.toString()
                            }.sumOf { it.totalQuestions }
                            val pop = remember(day) { Animatable(0f) }
                            LaunchedEffect(day) {
                                delay((6 - offset) * 45L)
                                pop.animateTo(1f, spring(dampingRatio = 0.6f, stiffness = 500f))
                            }
                            val s = pop.value
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.graphicsLayer {
                                    scaleX = 0.6f + 0.4f * s
                                    scaleY = 0.6f + 0.4f * s
                                    alpha = s
                                },
                            ) {
                                Box(
                                    Modifier.size(28.dp).clip(RoundedCornerShape(8.dp))
                                        .background(
                                            if (count > 0) MaterialTheme.colorScheme.primary.copy(alpha = 0.25f + 0.1f * minOf(count, 5))
                                            else MaterialTheme.colorScheme.surfaceContainerHigh),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (count > 0) Text("$count", fontSize = 10.sp, fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary)
                                }
                                Text(day.dayOfWeek.name.take(1), style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
            }
        }

        item {
            RevealItem(4) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(14.dp)) {
                    Text("Accuracy Trend", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(8.dp))
                    when (view) {
                        ViewMode.TREND -> TrendChart(trend)
                        ViewMode.BARS -> ModuleBars(moduleStats)
                        ViewMode.DONUT -> TypeDonut(typeStats)
                    }
                }
            }
            }
        }

        item {
            RevealItem(5) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(14.dp)) {
                    Text("Per-Module Accuracy", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(8.dp))
                    moduleStats.forEach { ms ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("M${ms.moduleNumber}", style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(32.dp))
                            Text(ms.title.take(22), style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.weight(1f), maxLines = 1)
                            Text(
                                ms.lastAccuracy?.let { "$it%" } ?: "—",
                                style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold,
                                color = when (ms.status) {
                                    ModuleStatus.mastered -> MaterialTheme.colorScheme.primary
                                    ModuleStatus.good -> MaterialTheme.colorScheme.tertiary
                                    ModuleStatus.needs_review, ModuleStatus.retake -> MaterialTheme.colorScheme.error
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                },
                            )
                        }
                    }
                }
            }
            }
        }

        item {
            RevealItem(6) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(14.dp)) {
                    Text("Question Types", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(8.dp))
                    typeStats.forEach { ts ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(ts.label, style = MaterialTheme.typography.bodySmall)
                                Text("${ts.correct}/${ts.answered} correct · ${ts.questions} total",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Text(ts.accuracy?.let { "$it%" } ?: "—",
                                style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
            }
        }
    }
}

/** Staggered fade+rise reveal for lazy items (plays when scrolled into view). */
@Composable
private fun RevealItem(index: Int, content: @Composable () -> Unit) {
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        delay((index * 45).toLong().coerceAtMost(400))
        visible = true
    }
    val alpha by animateFloatAsState(
        if (visible) 1f else 0f,
        animationSpec = tween(320), label = "revealAlpha",
    )
    val ty by animateFloatAsState(
        if (visible) 0f else 26f,
        animationSpec = spring(dampingRatio = 0.8f, stiffness = 400f), label = "revealY",
    )
    Box(
        Modifier.graphicsLayer {
            this.alpha = alpha
            translationY = ty
        },
    ) { content() }
}

@Composable
private fun StatCard(value: String, label: String, modifier: Modifier = Modifier) {
    Card(modifier = modifier, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
        Column(Modifier.padding(12.dp)) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun TrendChart(points: List<Pair<String, Int>>) {
    if (points.isEmpty()) {
        Text("Complete some quizzes to see your trend.", style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    val primary = MaterialTheme.colorScheme.primary
    val gridColor = MaterialTheme.colorScheme.outlineVariant
    val progress = remember { Animatable(0f) }
    LaunchedEffect(points.size) {
        progress.snapTo(0f)
        progress.animateTo(1f, spring(dampingRatio = 0.85f, stiffness = 120f))
    }
    val p = progress.value
    Canvas(Modifier.fillMaxWidth().height(140.dp)) {
        val w = size.width; val h = size.height
        val pad = 24f
        // grid lines
        for (i in 0..4) {
            val y = pad + (h - pad * 2) * i / 4
            drawLine(gridColor, Offset(0f, y), Offset(w, y), strokeWidth = 1f)
        }
        val n = points.size
        val stepX = if (n > 1) (w - pad) / (n - 1) else w
        val pts = points.mapIndexed { i, (_, acc) ->
            Offset(pad / 2 + i * stepX, h - pad - (h - pad * 2) * acc / 100f)
        }
        // partial draw: only show the first `p` fraction of points/segments
        val shown = (pts.size * p).coerceAtLeast(1f)
        val upto = kotlin.math.ceil(shown).toInt().coerceIn(1, pts.size)
        val fracInSeg = shown - (upto - 1)
        val visiblePts = pts.take(upto).toMutableList()
        if (fracInSeg < 1f && upto < pts.size) {
            val a = pts[upto - 1]; val b = pts[upto]
            visiblePts[visiblePts.lastIndex] = Offset(
                a.x + (b.x - a.x) * fracInSeg,
                a.y + (b.y - a.y) * fracInSeg,
            )
        }
        // area fill (fades in with progress)
        if (visiblePts.size >= 2) {
            val path = androidx.compose.ui.graphics.Path().apply {
                moveTo(visiblePts.first().x, h - pad)
                visiblePts.forEach { lineTo(it.x, it.y) }
                lineTo(visiblePts.last().x, h - pad)
                close()
            }
            drawPath(path, primary.copy(alpha = 0.12f * p))
        }
        // line
        for (i in 0 until visiblePts.size - 1) {
            drawLine(primary, visiblePts[i], visiblePts[i + 1], strokeWidth = 3f)
        }
        // points pop in near the end of the draw
        val dotAlpha = ((p - 0.75f) / 0.25f).coerceIn(0f, 1f)
        if (dotAlpha > 0f) {
            pts.forEachIndexed { i, pt ->
                val local = ((p * pts.size) - i).coerceIn(0f, 1f)
                if (local > 0f) {
                    drawCircle(primary, radius = 4f * local, center = pt, alpha = dotAlpha)
                }
            }
        }
        // labels
        val paint = androidx.compose.ui.graphics.Paint().asFrameworkPaint().apply {
            color = android.graphics.Color.GRAY; textSize = 24f
        }
        points.forEachIndexed { i, (label, acc) ->
            if (n <= 10 || i % (n / 10 + 1) == 0) {
                drawContext.canvas.nativeCanvas.drawText(label, pts[i].x - 20f, h - 4f, paint)
            }
        }
    }
}

@Composable
private fun ModuleBars(stats: List<ModuleStat>) {
    val primary = MaterialTheme.colorScheme.primary
    val maxCount = maxOf(1, stats.maxOfOrNull { it.questionsAnswered } ?: 1)
    Column(Modifier.fillMaxWidth().heightIn(min = 120.dp)) {
        Row(Modifier.fillMaxWidth().height(120.dp), horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Bottom) {
            stats.forEachIndexed { index, ms ->
                val frac = ms.questionsAnswered.toFloat() / maxCount
                val grow = remember(ms.moduleId) { Animatable(0f) }
                LaunchedEffect(ms.moduleId) {
                    delay(index * 35L)
                    grow.animateTo(frac, spring(dampingRatio = 0.72f, stiffness = 260f))
                }
                val g = grow.value
                Column(horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.weight(1f)) {
                    androidx.compose.foundation.layout.Box(
                        Modifier.width(14.dp).height((100 * g).dp.coerceAtLeast(4.dp))
                            .clip(RoundedCornerShape(4.dp))
                            .background(if (ms.questionsAnswered > 0) primary else MaterialTheme.colorScheme.surfaceContainerHigh),
                    )
                    Text("M${ms.moduleNumber}", fontSize = 8.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun TypeDonut(stats: List<TypeStat>) {
    val colors = listOf(
        MaterialTheme.colorScheme.primary,
        MaterialTheme.colorScheme.tertiary,
        MaterialTheme.colorScheme.secondary,
        MaterialTheme.colorScheme.error,
    )
    val total = stats.sumOf { it.questions }.coerceAtLeast(1)
    val progress = remember { Animatable(0f) }
    LaunchedEffect(stats.size) {
        progress.snapTo(0f)
        progress.animateTo(1f, spring(dampingRatio = 0.8f, stiffness = 140f))
    }
    val p = progress.value
    Row(verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(110.dp)) {
            val stroke = 22.dp.toPx()
            var start = -90f
            stats.forEachIndexed { i, ts ->
                val sweep = 360f * ts.questions / total * p
                drawArc(colors[i % colors.size], startAngle = start, sweepAngle = sweep,
                    useCenter = false, style = Stroke(stroke))
                start += 360f * ts.questions / total
            }
        }
        Spacer(Modifier.width(12.dp))
        Column {
            stats.forEachIndexed { i, ts ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(10.dp).clip(RoundedCornerShape(3.dp))
                        .background(colors[i % colors.size]))
                    Spacer(Modifier.width(6.dp))
                    Text("${ts.label.take(18)} (${ts.questions})", style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}
