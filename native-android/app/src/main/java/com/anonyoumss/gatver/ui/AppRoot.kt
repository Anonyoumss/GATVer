package com.anonyoumss.gatver.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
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

private data class NavDest(val screen: Screen, val icon: String, val label: String)

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun BottomNav(app: GatAppState) {
    val primary = listOf(
        NavDest(Screen.Practice, "menu_book", "Practice"),
        NavDest(Screen.Mocks, "rocket_launch", "Mocks"),
    )
    val sheetItems = listOf(
        NavDest(Screen.Stats, "bar_chart", "Statistics"),
        NavDest(Screen.History, "history_edu", "Test History"),
        NavDest(Screen.Mistakes, "troubleshoot", "Mistakes"),
        NavDest(Screen.Plan, "calendar_month", "Study Plan"),
        NavDest(Screen.Settings, "settings", "Settings"),
    )
    var sheetOpen by remember { mutableStateOf(false) }
    var settings by remember { mutableStateOf(app.settings) }

    // custom bar: Practice | Mocks | More, with sliding pill + icon spring
    val slotCount = 3f
    val selectedIndex = when (app.screen) {
        Screen.Practice -> 0f
        Screen.Mocks -> 1f
        else -> -1f
    }
    BoxWithConstraints(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface)
            .navigationBarsPadding()
            .height(68.dp),
    ) {
        val slotWidth = maxWidth / slotCount
        val pillOffset by androidx.compose.animation.core.animateDpAsState(
            targetValue = if (selectedIndex >= 0) slotWidth * selectedIndex + slotWidth * 0.22f else slotWidth * 2f,
            animationSpec = androidx.compose.animation.core.spring(
                dampingRatio = androidx.compose.animation.core.Spring.DampingRatioMediumBouncy,
                stiffness = androidx.compose.animation.core.Spring.StiffnessMediumLow,
            ),
            label = "navPill",
        )
        // pill indicator
        Box(
            Modifier
                .offset(x = pillOffset, y = 8.dp)
                .width(slotWidth * 0.56f)
                .height(52.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(MaterialTheme.colorScheme.secondaryContainer),
        )
        Row(Modifier.fillMaxSize()) {
            primary.forEachIndexed { i, dest ->
                val selected = app.screen == dest.screen
                NavSlot(dest.icon, dest.label, selected, Modifier.weight(1f)) {
                    app.screen = dest.screen
                }
            }
            // More slot
            val moreActive = sheetItems.any { app.screen == it.screen }
            NavSlot("more_horiz", "More", moreActive, Modifier.weight(1f)) { sheetOpen = true }
        }
    }

    if (sheetOpen) {
        ModalBottomSheet(onDismissRequest = { sheetOpen = false }) {
            Column(Modifier.padding(horizontal = 24.dp).navigationBarsPadding()) {
                sheetItems.forEach { dest ->
                    val selected = app.screen == dest.screen
                    ListItem(
                        headlineContent = { Text(dest.label) },
                        leadingContent = {
                            MaterialIcon(Icons.byName(dest.icon) ?: 0,
                                tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (selected) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent)
                            .clickable { sheetOpen = false; app.screen = dest.screen },
                    )
                }
                Spacer(Modifier.height(8.dp))
                // quick timed/untimed toggle (Focus-Plan rail footer style)
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    MaterialIcon(Icons.byName("timer") ?: 0, sizeSp = 20,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Timed mode", fontWeight = FontWeight.Medium)
                        Text("1 min per question", style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = settings.timedMode, onCheckedChange = {
                        settings = settings.copy(timedMode = it)
                        app.saveSettings(settings)
                    })
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun NavSlot(icon: String, label: String, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val scale by androidx.compose.animation.core.animateFloatAsState(
        targetValue = if (selected) 1.12f else 1f,
        animationSpec = androidx.compose.animation.core.spring(
            dampingRatio = androidx.compose.animation.core.Spring.DampingRatioMediumBouncy,
        ),
        label = "navIconScale",
    )
    val tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
    Column(
        modifier = modifier
            .fillMaxHeight()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        androidx.compose.foundation.layout.Box(contentAlignment = Alignment.Center) {
            MaterialIcon(Icons.byName(icon) ?: 0, tint = tint, sizeSp = 24,
                modifier = Modifier.graphicsLayer {
                    scaleX = scale; scaleY = scale
                })
        }
        Text(label, style = MaterialTheme.typography.labelSmall, color = tint)
    }
}
