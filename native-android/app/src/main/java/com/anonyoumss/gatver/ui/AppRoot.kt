package com.anonyoumss.gatver.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.plan.autoCheckPlanTasks
import com.anonyoumss.gatver.quiz.*

sealed interface Screen {
    data object Practice : Screen
    data object Mocks : Screen
    data object Stats : Screen
    data object History : Screen
    data object Mistakes : Screen
    data object Plan : Screen
    data object Settings : Screen
    data class ActiveQuiz(val state: QuizRuntimeState) : Screen
}

/** Mutable runtime state for an in-progress quiz. */
class QuizRuntimeState(
    val session: QuizSession,
    initialAnswers: Map<String, String> = emptyMap(),
    initialFlagged: Map<String, Boolean> = emptyMap(),
    initialIndex: Int = 0,
    initialElapsed: Int = 0,
    val startWallClock: Long = System.currentTimeMillis(),
) {
    var currentIndex by mutableIntStateOf(initialIndex)
    var answers by mutableStateOf(initialAnswers)
    var flagged by mutableStateOf(initialFlagged)
    var elapsedSeconds by mutableIntStateOf(initialElapsed)
    var finished by mutableStateOf(false)
    var paused by mutableStateOf(false)
    var revealed by mutableStateOf(false)
    var resultAttempt by mutableStateOf<QuizAttempt?>(null)
    var hintText by mutableStateOf<String?>(null)
    var hintLoading by mutableStateOf(false)
    var explainText by mutableStateOf<String?>(null)
    var explainLoading by mutableStateOf(false)
}

class GatAppState(val store: Store) {
    var settings by mutableStateOf(store.settings)
    var profile by mutableStateOf(store.profile)
    var attempts by mutableStateOf(store.attempts)
    var mistakes by mutableStateOf(store.mistakes)
    var pausedQuizzes by mutableStateOf(store.pausedQuizzes)
    var plan by mutableStateOf(store.plan)

    var screen by mutableStateOf<Screen>(Screen.Practice)
    var moreSheetOpen by mutableStateOf(false)

    fun saveSettings(s: AppSettings) { settings = s; store.settings = s }
    fun refresh() {
        attempts = store.attempts
        mistakes = store.mistakes
        pausedQuizzes = store.pausedQuizzes
        plan = store.plan
        profile = store.profile
        settings = store.settings
    }

    fun updateStreak() {
        val today = java.time.LocalDate.now().toString()
        val p = profile ?: UserProfile(createdAt = java.time.Instant.now().toString())
        val newProfile = if (p.lastActiveDate == today) p
        else {
            val yesterday = java.time.LocalDate.now().minusDays(1).toString()
            p.copy(
                streakDays = if (p.lastActiveDate == yesterday) p.streakDays + 1 else 1,
                lastActiveDate = today,
            )
        }
        profile = newProfile
        store.profile = newProfile
    }

    fun finishQuiz(qs: QuizRuntimeState, timedOut: Boolean = false) {
        val session = qs.session
        var correct = 0
        for (q in session.questions) {
            if (qs.answers[q.id] == q.correctLabel) correct++
            else if (qs.answers.containsKey(q.id)) {
                store.recordMistake(q.id, qs.answers[q.id] ?: "", java.time.Instant.now().toString())
            }
        }
        val now = java.time.Instant.now()
        val attempt = QuizAttempt(
            id = "att-${System.currentTimeMillis()}",
            sessionId = session.id,
            title = session.title,
            kind = session.kind,
            moduleId = session.moduleId,
            typeFilter = session.typeFilter,
            partIndex = session.partIndex,
            mockIndex = session.mockIndex,
            timed = session.timed,
            startedAt = java.time.Instant.ofEpochMilli(qs.startWallClock).toString(),
            completedAt = now.toString(),
            durationSeconds = qs.elapsedSeconds,
            totalQuestions = session.questions.size,
            correctCount = correct,
            accuracy = if (session.questions.isEmpty()) 0
                else Math.round(correct * 100f / session.questions.size),
            answers = qs.answers,
        )
        store.addAttempt(attempt)
        plan = autoCheckPlanTasks(store.plan, attempt)
        store.plan = plan
        store.removePaused(session.id)
        refresh()
        qs.resultAttempt = attempt
        qs.finished = true
        updateStreak()
    }

    fun pauseQuiz(qs: QuizRuntimeState, saveToLog: Boolean = true) {
        qs.paused = true
        if (saveToLog) {
            store.upsertPaused(PausedQuizState(
                session = qs.session,
                currentIdx = qs.currentIndex,
                answers = qs.answers,
                flagged = qs.flagged,
                elapsedSeconds = qs.elapsedSeconds,
                pausedAt = java.time.Instant.now().toString(),
            ))
            refresh()
        }
    }

    fun resumeQuiz(qs: QuizRuntimeState) { qs.paused = false }

    fun startQuiz(session: QuizSession, paused: PausedQuizState? = null) {
        screen = Screen.ActiveQuiz(QuizRuntimeState(
            session = session,
            initialAnswers = paused?.answers ?: emptyMap(),
            initialFlagged = paused?.flagged ?: emptyMap(),
            initialIndex = paused?.currentIdx ?: 0,
            initialElapsed = paused?.elapsedSeconds ?: 0,
        ))
    }

    fun exitQuiz(qs: QuizRuntimeState, discard: Boolean) {
        if (discard) {
            store.removePaused(qs.session.id)
            refresh()
        } else {
            pauseQuiz(qs)
        }
        screen = Screen.Practice
    }

    fun resumePaused(p: PausedQuizState) {
        store.removePaused(p.session.id)
        refresh()
        startQuiz(p.session, p)
    }
}

@Composable
fun AppRoot(store: Store) {
    val app = remember { GatAppState(store) }
    val settings = app.settings
    GatTheme(palette = settings.palette, themeMode = settings.theme) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Scaffold(
                bottomBar = {
                    if (app.screen !is Screen.ActiveQuiz) BottomNav(app)
                }
            ) { padding ->
                Box(Modifier.padding(padding).fillMaxSize()) {
                    when (val s = app.screen) {
                        Screen.Practice -> PracticeScreen(app)
                        Screen.Mocks -> MocksScreen(app)
                        Screen.Stats -> StatsScreen(app)
                        Screen.History -> HistoryScreen(app)
                        Screen.Mistakes -> MistakesScreen(app)
                        Screen.Plan -> PlanScreen(app)
                        Screen.Settings -> SettingsScreen(app)
                        is Screen.ActiveQuiz -> QuizScreen(app, s.state)
                    }
                }
            }
        }
    }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun BottomNav(app: GatAppState) {
    val items = listOf(
        Triple("practice", Icons.byName("menu_book") ?: 0, "Practice"),
        Triple("stats", Icons.byName("bar_chart") ?: 0, "Stats"),
        Triple("history", Icons.byName("history_edu") ?: 0, "History"),
        Triple("settings", Icons.byName("settings") ?: 0, "Settings"),
    )
    var sheetOpen by remember { mutableStateOf(false) }

    NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
        items.forEach { (key, code, label) ->
            val selected = when (key) {
                "practice" -> app.screen == Screen.Practice
                "stats" -> app.screen == Screen.Stats
                "history" -> app.screen == Screen.History
                "settings" -> app.screen == Screen.Settings
                else -> false
            }
            NavigationBarItem(
                selected = selected,
                onClick = {
                    app.screen = when (key) {
                        "practice" -> Screen.Practice
                        "stats" -> Screen.Stats
                        "history" -> Screen.History
                        else -> Screen.Settings
                    }
                },
                icon = { MaterialIcon(code, tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant, sizeSp = 24) },
                label = { Text(label, style = MaterialTheme.typography.labelSmall) },
            )
        }
        NavigationBarItem(
            selected = false,
            onClick = { sheetOpen = true },
            icon = { MaterialIcon(Icons.byName("more_horiz") ?: 0, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
            label = { Text("More", style = MaterialTheme.typography.labelSmall) },
        )
    }

    if (sheetOpen) {
        ModalBottomSheet(onDismissRequest = { sheetOpen = false }) {
            Column(Modifier.padding(horizontal = 24.dp, vertical = 16.dp)) {
                listOf(
                    Triple(Screen.Mocks, "rocket_launch", "Mock Tests"),
                    Triple(Screen.Mistakes, "troubleshoot", "Mistakes"),
                    Triple(Screen.Plan, "calendar_month", "Study Plan"),
                ).forEach { (screen, icon, label) ->
                    val selected = app.screen == screen
                    ListItem(
                        headlineContent = { Text(label) },
                        leadingContent = {
                            MaterialIcon(Icons.byName(icon) ?: 0,
                                tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { sheetOpen = false; app.screen = screen },
                    )
                }
            }
        }
    }
}
