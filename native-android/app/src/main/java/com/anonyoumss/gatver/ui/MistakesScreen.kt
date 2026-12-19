package com.anonyoumss.gatver.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.quiz.buildMistakeQuiz

@Composable
fun MistakesScreen(app: GatAppState) {
    var moduleFilter by remember { mutableStateOf<String?>(null) }
    var repeatOnly by remember { mutableStateOf(false) }

    val filtered = remember(app.mistakes, moduleFilter, repeatOnly) {
        app.mistakes.values.filter { m ->
            val q = Bank.questionsById[m.questionId] ?: return@filter false
            (moduleFilter == null || q.moduleId == moduleFilter) &&
                (!repeatOnly || m.missCount >= 2)
        }.sortedByDescending { it.missCount }
    }
    val filteredIds = filtered.map { it.questionId }
    val repeatIds = app.mistakes.values.filter { it.missCount >= 2 }.map { it.questionId }
    val timed = app.settings.timedMode

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Column {
                Text("Mistake Notebook", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("${app.mistakes.size} unique missed questions",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        item {
            Column {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = !repeatOnly, onClick = { repeatOnly = false },
                    label = { Text("All (${app.mistakes.size})") })
                FilterChip(selected = repeatOnly, onClick = { repeatOnly = true },
                    label = { Text("Repeat 2+ (${repeatIds.size})") })
            }
            Spacer(Modifier.height(8.dp))
            Row(Modifier.horizontalScroll(rememberScrollStateShim()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = moduleFilter == null, onClick = { moduleFilter = null }, label = { Text("All modules") })
                Bank.modules.forEach { m ->
                    FilterChip(selected = moduleFilter == m.id, onClick = {
                        moduleFilter = if (moduleFilter == m.id) null else m.id
                    }, label = { Text("M${m.number}") })
                }
            }
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { if (filteredIds.isNotEmpty()) app.startQuiz(buildMistakeQuiz(filteredIds, timed, repeatOnly)) },
                    enabled = filteredIds.isNotEmpty(),
                    modifier = Modifier.weight(1f),
                ) {
                    MaterialIcon(Icons.byName("school") ?: 0, sizeSp = 18)
                    Spacer(Modifier.width(6.dp))
                    Text("Quiz ${filteredIds.size} mistakes")
                }
                if (repeatIds.isNotEmpty()) {
                    OutlinedButton(onClick = {
                        app.startQuiz(buildMistakeQuiz(repeatIds, timed, true))
                    }) { Text("Repeat only") }
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
                    Text("No mistakes recorded yet. Answer questions incorrectly and they'll appear here.",
                        Modifier.padding(20.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }

        items(filtered, key = { it.questionId }) { m ->
            val q = Bank.questionsById[m.questionId] ?: return@items
            val mod = Bank.moduleById(q.moduleId)
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        AssistChip(
                            onClick = {},
                            label = { Text("Missed ${m.missCount}x", style = MaterialTheme.typography.labelSmall) },
                            colors = AssistChipDefaults.assistChipColors(
                                containerColor = if (m.missCount >= 2) MaterialTheme.colorScheme.errorContainer
                                else MaterialTheme.colorScheme.surfaceContainerHigh,
                                labelColor = if (m.missCount >= 2) MaterialTheme.colorScheme.onErrorContainer
                                else MaterialTheme.colorScheme.onSurfaceVariant,
                            ),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "${mod?.let { "M${it.number}" } ?: ""} · ${Bank.typeLabel(q.type)}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    androidx.compose.material3.Text(
                        htmlToAnnotated(q.promptText.take(200)),
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 3, overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        "You picked: ${m.lastSelectedLabel} · Correct: ${q.correctLabel}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        }
    }
}

@Composable
private fun rememberScrollStateShim() = androidx.compose.foundation.rememberScrollState()
