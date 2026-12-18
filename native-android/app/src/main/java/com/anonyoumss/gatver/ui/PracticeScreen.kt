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
import com.anonyoumss.gatver.stats.*

private val typeIcons = mapOf(
    QuestionType.analogy to "psychology",
    QuestionType.sentence_completion to "edit",
    QuestionType.contextual_error to "troubleshoot",
    QuestionType.reading to "summarize",
)

@Composable
fun PracticeScreen(app: GatAppState) {
    val stats = remember(app.attempts, app.mistakes) {
        computeModuleStats(app.attempts, app.mistakes)
    }
    val statById = stats.associateBy { it.moduleId }
    val mastered = stats.count { it.status == ModuleStatus.mastered }
    val needWork = stats.count { it.status == ModuleStatus.needs_review || it.status == ModuleStatus.retake }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("GATVer", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                    Text(
                        "${Bank.allQuestions.size} questions · ${Bank.modules.size} modules",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                app.profile?.let { p ->
                    if (p.streakDays > 0) {
                        AssistChip(
                            onClick = {},
                            label = { Text("${p.streakDays} day streak") },
                            leadingIcon = { MaterialIcon(Icons.byName("local_fire_department") ?: 0, sizeSp = 18, tint = MaterialTheme.colorScheme.primary) },
                        )
                    }
                }
            }
        }

        item {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text("$mastered", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        Text("mastered", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Column(Modifier.weight(1f)) {
                        Text("${stats.size}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                        Text("modules", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Column(Modifier.weight(1f)) {
                        Text("$needWork", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold,
                            color = if (needWork > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                        Text("need work", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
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

        item {
            Text("Modules", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(top = 8.dp))
        }

        items(Bank.modules) { mod ->
            val st = statById[mod.id]
            ModuleCard(app, mod, st)
        }
    }
}

@Composable
private fun ModuleCard(app: GatAppState, mod: GatModule, st: ModuleStat?) {
    val timed = app.settings.timedMode
    var expanded by remember { mutableStateOf(false) }
    val statusColor = when (st?.status) {
        ModuleStatus.mastered -> MaterialTheme.colorScheme.primary
        ModuleStatus.good -> MaterialTheme.colorScheme.tertiary
        ModuleStatus.needs_review -> MaterialTheme.colorScheme.error
        ModuleStatus.retake -> MaterialTheme.colorScheme.error
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    Card(
        modifier = Modifier.fillMaxWidth().clickable { expanded = !expanded },
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(40.dp).clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("${mod.number}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                }
                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                    Text(mod.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        buildString {
                            append("${mod.questions.size} questions")
                            st?.let {
                                append(" · ")
                                append(if (it.lastAccuracy != null) "Last ${it.lastAccuracy}%" else "Not started")
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (st != null && st.status != ModuleStatus.unseen) {
                    AssistChip(
                        onClick = {},
                        label = { Text(statusLabel(st.status), style = MaterialTheme.typography.labelSmall) },
                        colors = AssistChipDefaults.assistChipColors(
                            containerColor = statusColor.copy(alpha = 0.15f),
                            labelColor = statusColor,
                        ),
                    )
                }
                Spacer(Modifier.width(4.dp))
                MaterialIcon(if (expanded) Icons.byName("keyboard_arrow_up") ?: 0 else Icons.byName("keyboard_arrow_down") ?: 0,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant, sizeSp = 20)
            }

            if (expanded) {
                Spacer(Modifier.height(12.dp))
                Button(
                    onClick = { app.startQuiz(buildModuleQuiz(mod.id, timed)) },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Full Module Quiz (${mod.questions.size})") }
                Spacer(Modifier.height(8.dp))
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    QuestionType.entries.forEach { t ->
                        val qs = mod.questions.count { it.type == t }
                        if (qs > 0) {
                            OutlinedButton(
                                onClick = { app.startQuiz(buildModuleQuiz(mod.id, timed, t)) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                MaterialIcon(Icons.byName(typeIcons[t] ?: "school") ?: 0, sizeSp = 18,
                                    tint = MaterialTheme.colorScheme.primary)
                                Spacer(Modifier.width(8.dp))
                                Text("${Bank.typeLabel(t)} ($qs)")
                            }
                        }
                    }
                }
            }
        }
    }
}
