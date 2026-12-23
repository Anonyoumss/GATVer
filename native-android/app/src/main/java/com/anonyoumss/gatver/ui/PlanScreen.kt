package com.anonyoumss.gatver.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.plan.generateAiStudyPlan
import com.anonyoumss.gatver.plan.generateStudyPlan
import com.anonyoumss.gatver.quiz.buildMistakeQuiz
import com.anonyoumss.gatver.quiz.buildMock48
import com.anonyoumss.gatver.quiz.buildModuleQuiz
import com.anonyoumss.gatver.quiz.buildPart24
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun PlanScreen(app: GatAppState) {
    var startDate by remember { mutableStateOf(app.plan?.startDate ?: LocalDate.now().toString()) }
    var examDate by remember { mutableStateOf(app.plan?.examDate ?: LocalDate.now().plusDays(30).toString()) }
    var dailyHours by remember { mutableIntStateOf(app.plan?.dailyHours ?: 2) }
    var aiLoading by remember { mutableStateOf(false) }
    var aiMessage by remember { mutableStateOf<String?>(null) }
    var planError by remember { mutableStateOf<String?>(null) }
    var openDays by remember { mutableStateOf<Set<Int>?>(null) }
    var picking by remember { mutableStateOf<String?>(null) } // "start" | "exam" | null
    val scope = rememberCoroutineScope()

    // Native Material 3 date picker dialog
    picking?.let { which ->
        val state = rememberDatePickerState(
            initialSelectedDateMillis = runCatching {
                val iso = if (which == "start") startDate else examDate
                LocalDate.parse(iso).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
            }.getOrNull(),
        )
        DatePickerDialog(
            onDismissRequest = { picking = null },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { ms ->
                        val d = LocalDate.ofInstant(java.time.Instant.ofEpochMilli(ms), java.time.ZoneId.systemDefault())
                        val iso = d.format(DateTimeFormatter.ISO_LOCAL_DATE)
                        if (which == "start") startDate = iso else examDate = iso
                    }
                    picking = null
                }) { Text("OK") }
            },
            dismissButton = { TextButton(onClick = { picking = null }) { Text("Cancel") } },
        ) {
            DatePicker(state = state)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column {
                Text("Study Plan", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("Spaced repetition across all modules, sections, and mocks before your exam.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PlanDateField("Start", startDate, Modifier.weight(1f)) { picking = "start" }
                        PlanDateField("Exam", examDate, Modifier.weight(1f)) { picking = "exam" }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Daily study hours: $dailyHours", modifier = Modifier.weight(1f))
                        Slider(
                            value = dailyHours.toFloat(),
                            onValueChange = { dailyHours = it.toInt().coerceIn(1, 8) },
                            valueRange = 1f..8f,
                            steps = 6,
                            modifier = Modifier.weight(2f),
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = {
                            planError = null
                            val parsed = try {
                                LocalDate.parse(startDate); LocalDate.parse(examDate); true
                            } catch (e: Exception) { false }
                            if (!parsed) {
                                planError = "Dates must be YYYY-MM-DD (e.g. 2026-03-15)."
                            } else if (LocalDate.parse(examDate).isBefore(LocalDate.parse(startDate))) {
                                planError = "Exam date must be on or after the start date."
                            } else {
                                app.plan = generateStudyPlan(examDate, dailyHours, app.attempts, app.mistakes, startDate)
                                app.store.plan = app.plan
                                app.refresh()
                            }
                        }, modifier = Modifier.weight(1f)) {
                            MaterialIcon(Icons.byName("auto_awesome") ?: 0, sizeSp = 18)
                            Spacer(Modifier.width(6.dp))
                            Text("Generate Plan")
                        }
                        OutlinedButton(
                            onClick = {
                                if (app.settings.aiApiKey.isBlank()) {
                                    aiMessage = "Add your AI key in Settings first."
                                    return@OutlinedButton
                                }
                                aiLoading = true; aiMessage = null
                                scope.launch {
                                    aiMessage = try {
                                        val plan = generateAiStudyPlan(
                                            app.settings, examDate, dailyHours,
                                            app.attempts, app.mistakes, startDate,
                                        )
                                        app.plan = plan
                                        app.store.plan = plan
                                        app.refresh()
                                        "AI plan generated — ${plan.tasks.size} tasks from $startDate to $examDate."
                                    } catch (e: Exception) { "AI error: ${e.message}" }
                                    aiLoading = false
                                }
                            },
                            enabled = !aiLoading,
                            modifier = Modifier.weight(1f),
                        ) {
                            if (aiLoading) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                            else MaterialIcon(Icons.byName("rocket_launch") ?: 0, sizeSp = 18)
                            Spacer(Modifier.width(6.dp))
                            Text("AI Plan")
                        }
                    }
                    aiMessage?.let {
                        Text(it, style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    planError?.let {
                        Text(it, style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }

        val plan = app.plan
        if (plan == null) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                    Text("No plan yet. Set your dates and tap Generate Plan.",
                        Modifier.padding(20.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        } else {
            val today = LocalDate.now()
            val todayISO = today.toString()
            val daysLeft = try {
                ChronoUnit.DAYS.between(today, LocalDate.parse(plan.examDate))
            } catch (e: Exception) { 0 }
            val missed = plan.tasks.filter { !it.completed && it.dateISO.take(10) < todayISO }
            item {
                Text("$daysLeft days until exam · ${plan.tasks.size} tasks",
                    style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            }

            if (missed.isNotEmpty()) {
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                        Column(Modifier.padding(14.dp)) {
                            Text("Missed Parts (${missed.size})",
                                fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onErrorContainer)
                            Text("Clear these first, then continue with today's tasks.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer)
                            Spacer(Modifier.height(8.dp))
                            missed.forEach { PlanTaskCard(app, it, missed = true) }
                        }
                    }
                }
            }

            val grouped = plan.tasks.groupBy { it.dayIndex }.toSortedMap()
            val defaultOpen = grouped.entries.firstOrNull { (_, ts) ->
                ts.any { it.dateISO.take(10) == todayISO }
            }?.key ?: grouped.entries.firstOrNull { (_, ts) ->
                ts.any { it.dateISO.take(10) >= todayISO }
            }?.key ?: grouped.keys.firstOrNull()

            grouped.forEach { (day, tasks) ->
                val dayDate = try {
                    LocalDate.parse(tasks.first().dateISO.ifBlank { LocalDate.now().plusDays((day - 1).toLong()).toString() })
                } catch (e: Exception) { LocalDate.now().plusDays((day - 1).toLong()) }
                val isToday = dayDate == today
                val isPast = dayDate.isBefore(today)
                val missedHere = tasks.count { !it.completed && isPast }
                val open = openDays?.contains(day) ?: (day == defaultOpen)
                item(key = "day-$day") {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                            Row(
                                Modifier.fillMaxWidth().clickable {
                                    openDays = (openDays ?: setOfNotNull(defaultOpen)).let { cur ->
                                        if (cur.contains(day)) cur - day else cur + day
                                    }
                                },
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                MaterialIcon(
                                    Icons.byName(if (open) "expand_less" else "expand_more") ?: 0,
                                    sizeSp = 20, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    when {
                                        isToday -> "Today"
                                        isPast -> "Missed day"
                                        dayDate == today.plusDays(1) -> "Tomorrow"
                                        else -> dayDate.format(DateTimeFormatter.ofPattern("EEE, MMM d"))
                                    },
                                    fontWeight = FontWeight.Bold,
                                    color = if (isToday) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.onSurface,
                                    style = MaterialTheme.typography.titleSmall,
                                )
                                if (missedHere > 0) {
                                    Spacer(Modifier.width(8.dp))
                                    Text("$missedHere missed", style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold)
                                }
                                Spacer(Modifier.weight(1f))
                                Text("${tasks.count { it.completed }}/${tasks.size} done",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (open) {
                                Spacer(Modifier.height(8.dp))
                                tasks.forEach { PlanTaskCard(app, it) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PlanDateField(label: String, iso: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    OutlinedButton(onClick = onClick, modifier = modifier.fillMaxWidth()) {
        MaterialIcon(Icons.byName("calendar_month") ?: 0, sizeSp = 16)
        Spacer(Modifier.width(6.dp))
        Column(Modifier.weight(1f)) {
            Text(label, style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(iso, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
internal fun PlanTaskCard(app: GatAppState, t: StudyTask, missed: Boolean = false) {
    fun toggleTask() {
        if (app.plan != null) {
            val tasks = app.plan!!.tasks.map {
                if (it.id == t.id) it.copy(completed = !it.completed) else it
            }
            app.plan = app.plan!!.copy(tasks = tasks)
            app.store.plan = app.plan
        }
    }
    val checkScale by animateFloatAsState(
        targetValue = if (t.completed) 1f else 0f,
        animationSpec = spring(stiffness = 600f, dampingRatio = 0.6f),
        label = "checkScale",
    )
    val boxBg by animateColorAsState(
        targetValue = if (t.completed) MaterialTheme.colorScheme.primary
        else MaterialTheme.colorScheme.surfaceContainerHighest,
        label = "boxBg",
    )
    val boxBorder by animateColorAsState(
        targetValue = if (t.completed) MaterialTheme.colorScheme.primary
        else MaterialTheme.colorScheme.outlineVariant,
        label = "boxBorder",
    )
    Card(
        colors = CardDefaults.cardColors(
            containerColor = if (t.completed) MaterialTheme.colorScheme.surfaceContainer
            else MaterialTheme.colorScheme.surface),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            Modifier.padding(12.dp).clickable { toggleTask() },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier.size(26.dp)
                    .clip(RoundedCornerShape(7.dp))
                    .background(boxBg)
                    .border(1.5.dp, boxBorder, RoundedCornerShape(7.dp)),
                contentAlignment = Alignment.Center,
            ) {
                MaterialIcon(
                    Icons.Check, sizeSp = 16,
                    tint = MaterialTheme.colorScheme.onPrimary,
                    modifier = Modifier.scale(checkScale),
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(t.title, style = MaterialTheme.typography.bodyMedium,
                    color = if (t.completed) MaterialTheme.colorScheme.onSurfaceVariant
                    else MaterialTheme.colorScheme.onSurface)
                Text("~${t.estimatedMinutes} min · ${t.kind}" +
                    if (missed) " · was due ${t.dateISO.take(10)}" else "",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (missed) MaterialTheme.colorScheme.error
                    else MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(
                onClick = {
                    val timed = app.settings.timedMode
                    when (t.kind) {
                        "module" -> app.startQuiz(buildModuleQuiz(t.targetId, timed))
                        "part24" -> app.startQuiz(buildPart24((t.targetId.toIntOrNull() ?: 1) - 1, timed))
                        "mock48" -> app.startQuiz(buildMock48((t.targetId.toIntOrNull() ?: 1) - 1, timed))
                        "mistakes" -> {
                            val ids = app.mistakes.values.map { it.questionId }
                            if (ids.isNotEmpty()) app.startQuiz(buildMistakeQuiz(ids, timed, false))
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                ),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
            ) {
                MaterialIcon(Icons.PlayArrow, sizeSp = 15)
                Spacer(Modifier.width(4.dp))
                Text("Start", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

/** Compact "what do I do today" card shown on the Home screen. */
@Composable
fun TodayTasksCard(app: GatAppState) {
    val plan = app.plan
    if (plan == null) {
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
            Row(
                Modifier.fillMaxWidth().padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                MaterialIcon(Icons.byName("event_note") ?: 0, sizeSp = 22,
                    tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("No study plan yet", fontWeight = FontWeight.SemiBold)
                    Text("Generate one to see today's tasks",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                TextButton(onClick = { app.screen = Screen.Plan }) { Text("Plan") }
            }
        }
        return
    }
    val today = LocalDate.now().toString()
    val todayTasks = plan.tasks.filter { it.dateISO.take(10) == today }
    val missed = plan.tasks.filter { !it.completed && it.dateISO.take(10) < today }
    val due = plan.tasks.filter { !it.completed && it.dateISO.take(10) <= today }
    val doneToday = todayTasks.count { it.completed }
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                MaterialIcon(Icons.byName("today") ?: 0, sizeSp = 22,
                    tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(10.dp))
                Text("Today's Tasks", fontWeight = FontWeight.Bold,
                    modifier = Modifier.weight(1f))
                if (missed.isNotEmpty()) {
                    Text("${missed.size} missed",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.error,
                        fontWeight = FontWeight.Bold)
                    Spacer(Modifier.width(8.dp))
                }
                Text("$doneToday/${todayTasks.size}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(8.dp))
            if (missed.isNotEmpty()) {
                Text("Clear ${missed.size} missed task(s) from previous days first.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error)
                Spacer(Modifier.height(6.dp))
            }
            if (due.isEmpty()) {
                Text(
                    if (todayTasks.isEmpty()) "Nothing scheduled today — check the Study Plan."
                    else "All caught up for today. Nice work.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                due.take(4).forEach { PlanTaskCard(app, it, missed = it.dateISO.take(10) < today) }
                if (due.size > 4) {
                    TextButton(onClick = { app.screen = Screen.Plan }) {
                        Text("…and ${due.size - 4} more in Study Plan")
                    }
                }
            }
        }
    }
}
