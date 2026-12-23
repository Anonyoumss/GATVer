package com.anonyoumss.gatver.ui

import androidx.compose.foundation.background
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.quiz.buildModuleQuiz
import com.anonyoumss.gatver.quiz.buildReviewQuiz
import com.anonyoumss.gatver.stats.*

/** Home tab: big streak bar, paused tests, today's plan tasks, module suggestions. */
@Composable
fun PracticeScreen(app: GatAppState) {
    var showStreakInfo by remember { mutableStateOf(false) }
    val stats = remember(app.attempts, app.mistakes) {
        computeModuleStats(app.attempts, app.mistakes)
    }
    val statById = stats.associateBy { it.moduleId }
    val mastered = stats.count { it.status == ModuleStatus.mastered }
    val needWork = stats.count { it.status == ModuleStatus.needs_review || it.status == ModuleStatus.retake }

    // Modules to suggest: today's plan module tasks + weakest modules.
    val today = java.time.LocalDate.now().toString()
    val suggested = remember(app.plan, stats) {
        val fromPlan = app.plan?.tasks
            ?.filter { it.dateISO.take(10) <= today && !it.completed && it.kind == "module" }
            ?.mapNotNull { t -> Bank.modules.find { m -> "mod-${m.number}" == t.targetId || m.id == t.targetId } }
            ?.take(3) ?: emptyList()
        val weak = stats.filter { it.status == ModuleStatus.needs_review || it.status == ModuleStatus.retake }
            .sortedByDescending { it.mistakes }
            .mapNotNull { s -> Bank.modules.find { it.id == s.moduleId } }
            .take(3)
        (fromPlan + weak).distinctBy { it.id }.take(4)
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Column {
                Text("Home", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                Text(
                    "${Bank.allQuestions.size} questions · ${Bank.modules.size} modules",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        // Big streak bar — details only on click
        item {
            app.profile?.let { p ->
                Card(
                    modifier = Modifier.fillMaxWidth().clickable { showStreakInfo = true },
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                ) {
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        MaterialIcon(Icons.byName("local_fire_department") ?: 0,
                            sizeSp = 34, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text("${p.streakDays}",
                                style = MaterialTheme.typography.displaySmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onPrimaryContainer)
                            Text("day streak — tap for details",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.75f))
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("$mastered", style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                            Text("mastered", style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(Modifier.weight(1f)) {
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                        Column(Modifier.padding(12.dp)) {
                            Text("${stats.size}", style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold)
                            Text("modules", style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                Column(Modifier.weight(1f)) {
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                        Column(Modifier.padding(12.dp)) {
                            Text("$needWork", style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (needWork > 0) MaterialTheme.colorScheme.error
                                else MaterialTheme.colorScheme.primary)
                            Text("need work", style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        item { TodayTasksCard(app) }

        item {
            Card(
                modifier = Modifier.fillMaxWidth().clickable {
                    app.startQuiz(buildReviewQuiz(app.attempts, app.mistakes, app.settings.timedMode))
                },
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
            ) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    MaterialIcon(Icons.Bedtime, sizeSp = 26, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Test Night Review", fontWeight = FontWeight.Bold)
                        Text("24 questions weighted to your weakest and least-practiced items",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    MaterialIcon(Icons.PlayArrow, sizeSp = 18, tint = MaterialTheme.colorScheme.primary)
                }
            }
        }

        if (app.pausedQuizzes.isNotEmpty()) {
            item {
                Text("Paused Tests (${app.pausedQuizzes.size})",
                    style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 8.dp))
            }
            items(app.pausedQuizzes) { p ->
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer)) {
                    Column(Modifier.fillMaxWidth().padding(14.dp)) {
                        Text(p.session.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text("${p.session.questions.size} questions · saved ${p.pausedAt.take(10)}",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onTertiaryContainer)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                            Button(onClick = { app.resumePaused(p) }) { Text("Resume") }
                            OutlinedButton(onClick = {
                                app.store.removePaused(p.session.id); app.refresh()
                            }) { Text("Discard") }
                        }
                    }
                }
            }
        }

        if (suggested.isNotEmpty()) {
            item {
                Text("Suggested for you", style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
            }
            items(suggested) { mod ->
                val st = statById[mod.id]
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                    Row(
                        Modifier.fillMaxWidth().padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f).clickable { app.screen = Screen.ModuleDetail(mod.id) }) {
                            mod.nickname?.let {
                                Text(it, style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                            }
                            Text(mod.title, fontWeight = FontWeight.SemiBold, maxLines = 1,
                                overflow = TextOverflow.Ellipsis)
                            Text(
                                st?.let { s -> "Last ${s.lastAccuracy ?: "—"}% · ${s.mistakes} mistakes" }
                                    ?: "Not started yet",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Button(
                            onClick = { app.startQuiz(buildModuleQuiz(mod.id, app.settings.timedMode)) },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            MaterialIcon(Icons.PlayArrow, sizeSp = 16)
                            Spacer(Modifier.width(4.dp))
                            Text("Take it")
                        }
                    }
                }
            }
        }
    }

    if (showStreakInfo) {
        val dates = Streak.allActiveDates(app.profile, app.attempts)
        val longest = maxOf(app.profile?.longestStreak ?: 0, Streak.longestStreak(dates))
        val cur = Streak.currentStreak(dates)
        AlertDialog(
            onDismissRequest = { showStreakInfo = false },
            confirmButton = { TextButton(onClick = { showStreakInfo = false }) { Text("Close") } },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    MaterialIcon(Icons.byName("local_fire_department") ?: 0,
                        tint = MaterialTheme.colorScheme.primary, sizeSp = 24)
                    Spacer(Modifier.width(8.dp))
                    Text("Your Streak")
                }
            },
            text = {
                Column {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StreakStat("Current", "$cur d", Modifier.weight(1f))
                        StreakStat("Longest", "$longest d", Modifier.weight(1f))
                        StreakStat("Active days", "${dates.size}", Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("LAST 30 DAYS", style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(8.dp))
                    val today = java.time.LocalDate.now()
                    Column {
                        (4 downTo 0).forEach { week ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                (0 until 7).forEach { dow ->
                                    val day = today.minusDays(((week * 7) + (6 - dow)).toLong())
                                    val active = day.toString() in dates
                                    Box(
                                        Modifier.size(30.dp).clip(RoundedCornerShape(7.dp))
                                            .background(
                                                if (active) MaterialTheme.colorScheme.primary
                                                else MaterialTheme.colorScheme.surfaceContainerHigh),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        if (active) MaterialIcon(Icons.byName("check") ?: 0,
                                            sizeSp = 14, tint = MaterialTheme.colorScheme.onPrimary)
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text("Finish any quiz on a day to keep the chain alive.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            },
        )
    }
}

@Composable
private fun StreakStat(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier.clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
