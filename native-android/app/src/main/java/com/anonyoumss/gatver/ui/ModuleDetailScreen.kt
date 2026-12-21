package com.anonyoumss.gatver.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.quiz.buildModuleQuiz
import com.anonyoumss.gatver.stats.*

/** Full-page module cover: nickname, memory story, stats and analytics. */
@Composable
fun ModuleDetailScreen(app: GatAppState, moduleId: String) {
    val mod = Bank.moduleById(moduleId) ?: return
    val timed = app.settings.timedMode
    val qStats = remember(app.attempts) { computeQuestionStats(app.attempts) }
    val analytics = remember(moduleId, app.attempts) {
        computeModuleAnalytics(moduleId, app.attempts, qStats)
    }
    val displayTitle = mod.nickname?.let { "$it (${mod.title})" } ?: mod.title

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = { app.screen = Screen.Practice }) {
                MaterialIcon(Icons.ArrowBack, sizeSp = 18)
                Spacer(Modifier.width(4.dp))
                Text("Modules")
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AssistChip(onClick = {}, label = { Text("Module ${mod.number}") })
                    mod.score?.let { AssistChip(onClick = {}, label = { Text("Score $it") }) }
                    if (mod.flaggedCount > 0) {
                        AssistChip(
                            onClick = {},
                            label = { Text("⚑ ${mod.flaggedCount} flagged") },
                            colors = AssistChipDefaults.assistChipColors(
                                containerColor = MaterialTheme.colorScheme.errorContainer,
                                labelColor = MaterialTheme.colorScheme.onErrorContainer,
                            ),
                        )
                    }
                    AssistChip(onClick = {}, label = { Text("${mod.questions.size} questions") })
                }
                mod.nickname?.let {
                    Text(it, style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                }
                Text(displayTitle, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text(
                    "${mod.passages.size} passages · ${timedModeLabel(timed)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                mod.memoryStory?.let { story ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                MaterialIcon(Icons.Psychology, sizeSp = 18,
                                    tint = MaterialTheme.colorScheme.onPrimaryContainer)
                                Spacer(Modifier.width(8.dp))
                                Text("Memory Story", fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer)
                            }
                            Text(story, style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer)
                            Text("Read once before the quiz — each sentence encodes a question and its answer.",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.7f))
                        }
                    }
                }

                Button(onClick = { app.startQuiz(buildModuleQuiz(mod.id, timed)) },
                    modifier = Modifier.fillMaxWidth()) {
                    MaterialIcon(Icons.PlayArrow, sizeSp = 18)
                    Spacer(Modifier.width(6.dp))
                    Text("Start Full Module")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QuestionType.entries.forEach { t ->
                        val count = mod.questions.count { it.type == t }
                        if (count > 0) {
                            OutlinedButton(
                                onClick = { app.startQuiz(buildModuleQuiz(mod.id, timed, t)) },
                                modifier = Modifier.weight(1f),
                            ) { Text(Bank.typeLabel(t).take(12), maxLines = 1) }
                        }
                    }
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Your Progress", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatTile("Attempts", "${analytics.attempts}",
                        analytics.lastAttemptAt?.take(10) ?: "Never")
                    StatTile("Done", "${analytics.questionsAnswered}", "of ${mod.questions.size}")
                    StatTile("Accuracy", analytics.accuracy?.let { "$it%" } ?: "—",
                        analytics.bestAccuracy?.let { "Best $it%" } ?: "")
                    StatTile("Unseen", "${analytics.unseenCount}", "questions")
                }
                analytics.byType.filter { it.answered > 0 }.forEach { t ->
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(Bank.typeLabel(t.type), style = MaterialTheme.typography.labelMedium)
                            Text("${t.accuracy ?: 0}% (${t.correct}/${t.answered})",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        LinearProgressIndicator(
                            progress = { (t.accuracy ?: 0) / 100f },
                            modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                            color = when {
                                (t.accuracy ?: 0) >= 85 -> MaterialTheme.colorScheme.primary
                                (t.accuracy ?: 0) >= 70 -> MaterialTheme.colorScheme.tertiary
                                else -> MaterialTheme.colorScheme.error
                            },
                            trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                        )
                    }
                }
            }
        }

        if (mod.takeaways.isNotEmpty()) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Key Takeaways", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                    mod.takeaways.forEach { t ->
                        Column {
                            Text(t.title, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
                            Text(t.text, style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
private fun StatTile(label: String, value: String, sub: String) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
        Column(Modifier.padding(12.dp)) {
            Text(label.uppercase(), style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            if (sub.isNotEmpty()) Text(sub, style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

private fun timedModeLabel(timed: Boolean) = if (timed) "Timed (1 min/Q)" else "Untimed"
