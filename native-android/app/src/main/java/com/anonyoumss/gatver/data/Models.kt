package com.anonyoumss.gatver.data

import kotlinx.serialization.Serializable

@Serializable
enum class QuestionType { analogy, sentence_completion, contextual_error, reading }

@Serializable
data class Choice(val label: String, val text: String)

@Serializable
data class Question(
    val id: String,
    val number: Int = 0,
    val moduleId: String = "",
    val moduleNumber: Int = 0,
    val moduleTitle: String = "",
    val type: QuestionType,
    val passageId: String? = null,
    val promptText: String = "",
    val promptHtml: String = "",
    val choices: List<Choice> = emptyList(),
    val correctLabel: String = "",
    val answerSource: String? = null,
    val note: String? = null,
    val confidence: String? = null,
    val flagged: Boolean = false,
    val flagLevel: Int = 0,
    val relationship: String? = null,
    val generatedOptions: List<String> = emptyList(),
)

@Serializable
data class Passage(
    val id: String,
    val title: String = "",
    val bodyHtml: String = "",
    val underlinedWords: List<String> = emptyList(),
    val generated: Boolean = false,
    val partlyGenerated: Boolean = false,
)

@Serializable
data class Takeaway(val title: String = "", val text: String = "")

@Serializable
data class GatModule(
    val id: String,
    val number: Int,
    val title: String,
    val nickname: String? = null,
    val memoryStory: String? = null,
    val score: String? = null,
    val flaggedCount: Int = 0,
    val passages: List<Passage> = emptyList(),
    val questions: List<Question> = emptyList(),
    val takeaways: List<Takeaway> = emptyList(),
)

@Serializable
data class GatBank(val modules: List<GatModule>)

@Serializable
enum class QuizModeKind { module, module_type, part24, mock48, mistakes, review }

@Serializable
data class QuizSession(
    val id: String,
    val title: String,
    val subtitle: String = "",
    val kind: QuizModeKind,
    val moduleId: String? = null,
    val typeFilter: QuestionType? = null,
    val partIndex: Int? = null,
    val mockIndex: Int? = null,
    val timed: Boolean = false,
    val secondsPerQuestion: Int = 60,
    val questions: List<Question> = emptyList(),
    // passages needed by this session, keyed by id
    val passages: Map<String, Passage> = emptyMap(),
)

@Serializable
data class PausedQuizState(
    val session: QuizSession,
    val currentIdx: Int = 0,
    val answers: Map<String, String> = emptyMap(),
    val flagged: Map<String, Boolean> = emptyMap(),
    val elapsedSeconds: Int = 0,
    val pausedAt: String = "",
)

@Serializable
data class QuizAttempt(
    val id: String,
    val sessionId: String,
    val title: String,
    val kind: QuizModeKind,
    val moduleId: String? = null,
    val typeFilter: QuestionType? = null,
    val partIndex: Int? = null,
    val mockIndex: Int? = null,
    val timed: Boolean = false,
    val startedAt: String = "",
    val completedAt: String = "",
    val durationSeconds: Int = 0,
    val totalQuestions: Int = 0,
    val correctCount: Int = 0,
    val accuracy: Int = 0,
    val answers: Map<String, String> = emptyMap(),
)

@Serializable
data class MistakeRecord(
    val questionId: String,
    val missCount: Int = 1,
    val lastMissedAt: String = "",
    val lastSelectedLabel: String = "",
)

@Serializable
data class StudyTask(
    val id: String,
    val dayIndex: Int,
    val dateISO: String = "",
    val title: String,
    val kind: String, // "module" | "part24" | "mock48" | "mistakes"
    val targetId: String,
    val passNumber: Int? = null,
    val estimatedMinutes: Int = 30,
    val completed: Boolean = false,
)

@Serializable
data class StudyPlan(
    /** Day the plan starts (YYYY-MM-DD). Tasks run from this date to examDate. */
    val startDate: String? = null,
    val examDate: String,
    val dailyHours: Int = 2,
    val createdAt: String = "",
    val generatedBy: String? = null,
    val tasks: List<StudyTask> = emptyList(),
)

@Serializable
data class Quote(val text: String = "", val source: String = "")

@Serializable
data class UserProfile(
    val createdAt: String = "",
    val streakDays: Int = 0,
    val lastActiveDate: String? = null,
    val displayName: String? = null,
    /** Every calendar day (YYYY-MM-DD) with at least one finished question. */
    val activeDates: List<String> = emptyList(),
    val longestStreak: Int = 0,
)

@Serializable
enum class ThemeMode { system, light, dark }
@Serializable
enum class ColorPalette { teal, ocean, slate }
@Serializable
enum class AiProvider { gemini, openai }

@Serializable
data class AppSettings(
    val theme: ThemeMode = ThemeMode.system,
    val palette: ColorPalette = ColorPalette.teal,
    val aiProvider: AiProvider = AiProvider.gemini,
    val aiModel: String = "gemini-4-hydrogen",
    val aiApiKey: String = "",
    val githubToken: String = "",
    val githubGistId: String = "",
    val supabaseUrl: String = "",
    val supabaseAnonKey: String = "",
    val timedMode: Boolean = true,
    val remindersEnabled: Boolean = false,
    val readerUnlocked: Boolean = false,
)
