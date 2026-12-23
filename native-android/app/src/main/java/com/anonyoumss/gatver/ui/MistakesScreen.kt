package com.anonyoumss.gatver.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import com.anonyoumss.gatver.ai.MistakeStoryItem
import com.anonyoumss.gatver.ai.generateMistakeStory
import com.anonyoumss.gatver.ai.getQuestionHint
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.quiz.buildMistakeQuiz
import com.anonyoumss.gatver.quiz.buildReviewQuiz
import kotlinx.coroutines.launch

@Composable
fun MistakesScreen(app: GatAppState) {
    var moduleFilter by remember { mutableStateOf<String?>(null) }
    var repeatOnly by remember { mutableStateOf(false) }
    var checked by remember { mutableStateOf(setOf<String>()) }
    var picks by remember { mutableStateOf(mapOf<String, String>()) }
    var story by remember { mutableStateOf<String?>(null) }
    var storyLoading by remember { mutableStateOf(false) }
    var storyErr by remember { mutableStateOf<String?>(null) }
    var hints by remember { mutableStateOf(mapOf<String, String>()) }
    var hintLoading by remember { mutableStateOf(setOf<String>()) }
    val storyScope = rememberCoroutineScope()
    val context = LocalContext.current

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
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Mistake Notebook", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text("${app.mistakes.size} unique missed questions",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { exportMistakesHtml(context, app) }) {
                    MaterialIcon(Icons.byName("download") ?: 0)
                }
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
                OutlinedButton(
                    onClick = {
                        if (checked.isNotEmpty()) {
                            app.startQuiz(buildMistakeQuiz(checked.toList(), timed, false))
                        }
                    },
                    enabled = checked.isNotEmpty(),
                    modifier = Modifier.weight(1f),
                ) {
                    MaterialIcon(Icons.byName("playlist_add") ?: 0, sizeSp = 18)
                    Spacer(Modifier.width(6.dp))
                    Text("Selected (${checked.size})")
                }
                Button(
                    onClick = { if (filteredIds.isNotEmpty()) app.startQuiz(buildMistakeQuiz(filteredIds, timed, repeatOnly)) },
                    enabled = filteredIds.isNotEmpty(),
                    modifier = Modifier.weight(1f),
                ) {
                    MaterialIcon(Icons.byName("school") ?: 0, sizeSp = 18)
                    Spacer(Modifier.width(6.dp))
                    Text("Filtered (${filteredIds.size})")
                }
            }
            if (repeatIds.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = {
                    app.startQuiz(buildMistakeQuiz(repeatIds, timed, true))
                }) { Text("Repeat mistakes only (${repeatIds.size})") }
            }
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = { app.startQuiz(buildReviewQuiz(app.attempts, app.mistakes, timed)) },
                enabled = app.attempts.isNotEmpty(),
                modifier = Modifier.fillMaxWidth(),
            ) {
                MaterialIcon(Icons.Bedtime, sizeSp = 18)
                Spacer(Modifier.width(6.dp))
                Text("Test Night Review — weakest + least practiced")
            }
        }

        if (app.mistakes.isNotEmpty()) {
            item {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically) {
                            Text("Your Mistake Story", fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.titleSmall)
                            TextButton(
                                onClick = {
                                    storyLoading = true; storyErr = null
                                    storyScope.launch {
                                        try {
                                            val items = filtered.take(25).mapNotNull { m ->
                                                val q = Bank.questionsById[m.questionId] ?: return@mapNotNull null
                                                MistakeStoryItem(
                                                    question = q.promptText, type = q.type.name,
                                                    picked = m.lastSelectedLabel, correct = q.correctLabel,
                                                    misses = m.missCount,
                                                )
                                            }
                                            story = if (items.isEmpty()) "No mistakes to explain yet."
                                            else generateMistakeStory(app.settings, items)
                                        } catch (e: Exception) {
                                            storyErr = e.message ?: "Could not generate story."
                                        } finally { storyLoading = false }
                                    }
                                },
                                enabled = !storyLoading,
                            ) {
                                MaterialIcon(Icons.AutoStories, sizeSp = 16)
                                Spacer(Modifier.width(4.dp))
                                Text(if (storyLoading) "Writing…" else if (story != null) "Regenerate" else "Generate story")
                            }
                        }
                        storyErr?.let { Text(it, color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.labelSmall) }
                        if (story != null) {
                            Text(story!!, style = MaterialTheme.typography.bodyMedium)
                        } else if (!storyLoading) {
                            Text("AI turns your most-missed questions into a short story about your weak patterns.",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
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
            val pick = picks[m.questionId]
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = m.questionId in checked,
                            onCheckedChange = { on ->
                                checked = if (on) checked + m.questionId else checked - m.questionId
                            },
                        )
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
                            modifier = Modifier.weight(1f),
                        )
                        if (pick != null) {
                            Text(
                                if (pick == q.correctLabel) "Correct!" else "Wrong (ans ${q.correctLabel})",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (pick == q.correctLabel) MaterialTheme.colorScheme.primary
                                else MaterialTheme.colorScheme.error,
                            )
                        }
                    }
                    androidx.compose.material3.Text(
                        htmlToAnnotated(q.promptText.take(200)),
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 3, overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(Modifier.height(8.dp))
                    q.choices.forEach { ch ->
                        val revealed = pick != null
                        val isCorrect = ch.label == q.correctLabel
                        val isPicked = pick == ch.label
                        val bg = when {
                            revealed && isCorrect -> MaterialTheme.colorScheme.primaryContainer
                            revealed && isPicked -> MaterialTheme.colorScheme.errorContainer
                            isPicked -> MaterialTheme.colorScheme.secondaryContainer
                            else -> MaterialTheme.colorScheme.surfaceContainerHigh
                        }
                        Row(
                            Modifier.fillMaxWidth()
                                .padding(vertical = 2.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(bg)
                                .clickable(enabled = !revealed) {
                                    picks = picks + (m.questionId to ch.label)
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(ch.label, fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.labelMedium,
                                modifier = Modifier.width(24.dp))
                            Text(ch.text, style = MaterialTheme.typography.bodySmall,
                                maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    if (pick == null) {
                        Text(
                            "Last time you picked ${m.lastSelectedLabel}. Answer to reveal.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    val hint = hints[m.questionId]
                    val loadingHint = m.questionId in hintLoading
                    OutlinedButton(
                        onClick = {
                            hintLoading = hintLoading + m.questionId
                            storyScope.launch {
                                try {
                                    hints = hints + (m.questionId to getQuestionHint(app.settings, q))
                                } catch (e: Exception) {
                                    hints = hints + (m.questionId to "AI error: ${e.message}")
                                } finally {
                                    hintLoading = hintLoading - m.questionId
                                }
                            }
                        },
                        enabled = !loadingHint && app.settings.aiApiKey.isNotBlank(),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    ) {
                        if (loadingHint) {
                            CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp)
                        } else {
                            MaterialIcon(Icons.byName("lightbulb") ?: 0, sizeSp = 16)
                        }
                        Spacer(Modifier.width(6.dp))
                        Text(if (hint == null) "AI hint" else "Regenerate hint",
                            style = MaterialTheme.typography.labelMedium)
                    }
                    hint?.let {
                        Spacer(Modifier.height(6.dp))
                        Card(colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.secondaryContainer)) {
                            Text(it, Modifier.padding(10.dp),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSecondaryContainer)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun rememberScrollStateShim() = androidx.compose.foundation.rememberScrollState()
