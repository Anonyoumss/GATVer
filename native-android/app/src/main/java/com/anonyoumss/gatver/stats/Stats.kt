package com.anonyoumss.gatver.stats

import com.anonyoumss.gatver.data.*

enum class ModuleStatus { unseen, mastered, good, needs_review, retake }

data class ModuleStat(
    val moduleId: String,
    val moduleNumber: Int,
    val title: String,
    val attempts: Int,
    val questionsAnswered: Int,
    val correct: Int,
    val bestAccuracy: Int?,
    val lastAccuracy: Int?,
    val mistakes: Int,
    val status: ModuleStatus,
)

data class TypeStat(
    val type: QuestionType,
    val label: String,
    val questions: Int,
    val answered: Int,
    val correct: Int,
    val accuracy: Int?,
    val mistakes: Int,
)

data class TopicStat(val key: String, val label: String, val count: Int)

private const val MASTERY = 85
private const val REVIEW = 70

fun computeModuleStats(attempts: List<QuizAttempt>, mistakes: Map<String, MistakeRecord>): List<ModuleStat> {
    val mistakeCountByModule = mutableMapOf<String, Int>()
    for (m in mistakes.values) {
        val q = Bank.questionsById[m.questionId] ?: continue
        mistakeCountByModule[q.moduleId] = (mistakeCountByModule[q.moduleId] ?: 0) + 1
    }
    return Bank.modules.map { mod ->
        val modAttempts = attempts.filter {
            (it.kind == QuizModeKind.module || it.kind == QuizModeKind.module_type) && it.moduleId == mod.id
        }
        val questionsAnswered = modAttempts.sumOf { it.totalQuestions }
        val correct = modAttempts.sumOf { it.correctCount }
        val accuracies = modAttempts.map { it.accuracy }
        val last = modAttempts.firstOrNull()
        val status = when {
            modAttempts.isEmpty() -> ModuleStatus.unseen
            (accuracies.maxOrNull() ?: 0) >= MASTERY && (last?.accuracy ?: 0) >= MASTERY -> ModuleStatus.mastered
            (last?.accuracy ?: 0) >= REVIEW -> ModuleStatus.good
            (last?.accuracy ?: 0) >= 40 -> ModuleStatus.needs_review
            else -> ModuleStatus.retake
        }
        ModuleStat(
            moduleId = mod.id,
            moduleNumber = mod.number,
            title = mod.title,
            attempts = modAttempts.size,
            questionsAnswered = questionsAnswered,
            correct = correct,
            bestAccuracy = accuracies.maxOrNull(),
            lastAccuracy = last?.accuracy,
            mistakes = mistakeCountByModule[mod.id] ?: 0,
            status = status,
        )
    }
}

fun computeTypeStats(attempts: List<QuizAttempt>, mistakes: Map<String, MistakeRecord>): List<TypeStat> {
    return QuestionType.entries.map { type ->
        var answered = 0
        var correct = 0
        for (a in attempts) {
            for ((qid, chosen) in a.answers) {
                val q = Bank.questionsById[qid] ?: continue
                if (q.type != type) continue
                answered++
                if (chosen == q.correctLabel) correct++
            }
        }
        val mistakeCount = mistakes.values.count { m ->
            Bank.questionsById[m.questionId]?.type == type
        }
        TypeStat(
            type = type,
            label = Bank.typeLabel(type),
            questions = Bank.modules.sumOf { m -> m.questions.count { it.type == type } },
            answered = answered,
            correct = correct,
            accuracy = if (answered > 0) Math.round(correct * 100f / answered) else null,
            mistakes = mistakeCount,
        )
    }
}

fun computeTopicStats(attempts: List<QuizAttempt>): List<TopicStat> {
    val counts = mutableMapOf<String, Int>()
    for (a in attempts) {
        for (qid in a.answers.keys) {
            val q = Bank.questionsById[qid] ?: continue
            val key = "${q.moduleId}::${q.type}"
            counts[key] = (counts[key] ?: 0) + 1
        }
    }
    val byModule = Bank.modules.associateBy { it.id }
    return counts.entries
        .map { (key, count) ->
            val parts = key.split("::")
            val mod = byModule[parts[0]]
            TopicStat(
                key = key,
                label = "${mod?.let { "M${it.number}" } ?: "?"} · ${Bank.typeLabel(QuestionType.valueOf(parts[1]))}",
                count = count,
            )
        }
        .sortedByDescending { it.count }
}

fun computeTrend(attempts: List<QuizAttempt>): List<Pair<String, Int>> =
    attempts.asReversed().map { a ->
        (if (a.title.length > 18) a.title.take(18) + "…" else a.title) to a.accuracy
    }

fun statusLabel(s: ModuleStatus): String = when (s) {
    ModuleStatus.mastered -> "Mastered"
    ModuleStatus.good -> "Good"
    ModuleStatus.needs_review -> "Needs Review"
    ModuleStatus.retake -> "Retake Advised"
    ModuleStatus.unseen -> "Not Started"
}

fun formatDuration(sec: Int): String {
    val h = sec / 3600
    val m = (sec % 3600) / 60
    val s = sec % 60
    return if (h > 0) "%dh %02dm".format(h, m) else "%dm %02ds".format(m, s)
}

data class ReadinessResult(
    val score: Int,
    val label: String,
    val weakest: List<ModuleStat>,
    val attemptedModules: Int,
    val totalModules: Int,
)

/** Exam readiness — mirrors computeReadiness in src/utils/stats.ts. */
fun computeReadiness(moduleStats: List<ModuleStat>): ReadinessResult {
    val attempted = moduleStats.filter { it.attempts > 0 }
    val total = moduleStats.size.coerceAtLeast(1)
    if (attempted.isEmpty()) {
        return ReadinessResult(0, "Not started", emptyList(), 0, total)
    }
    val scored = attempted.map { m ->
        val acc = m.lastAccuracy ?: m.bestAccuracy ?: 0
        val penalty = minOf(25.0, (m.mistakes.toDouble() / maxOf(m.questionsAnswered, 1)) * 100 * 0.5)
        m to maxOf(0.0, acc - penalty)
    }
    val mean = scored.sumOf { it.second } / scored.size
    val coverage = attempted.size.toDouble() / total
    val score = Math.round(mean * (0.35 + 0.65 * coverage)).toInt()
    val weakest = scored.sortedBy { it.second }.take(3).map { it.first }
    val label = when {
        score >= 75 -> "On track"
        score >= 50 -> "Building"
        score >= 25 -> "Needs work"
        else -> "Behind"
    }
    return ReadinessResult(score, label, weakest, attempted.size, total)
}

/** Per-question exposure stats derived from recorded attempts. */
data class QuestionStat(val seen: Int, val correct: Int)

fun computeQuestionStats(attempts: List<QuizAttempt>): Map<String, QuestionStat> {
    val stats = mutableMapOf<String, Pair<Int, Int>>()
    for (attempt in attempts) {
        for ((qid, label) in attempt.answers) {
            val q = Bank.questionsById[qid] ?: continue
            val (seen, correct) = stats[qid] ?: (0 to 0)
            stats[qid] = (seen + 1) to (correct + if (label == q.correctLabel) 1 else 0)
        }
    }
    return stats.mapValues { (_, v) -> QuestionStat(v.first, v.second) }
}

data class ModuleTypeAccuracy(
    val type: QuestionType,
    val answered: Int,
    val correct: Int,
    val accuracy: Int?,
)

data class ModuleAnalytics(
    val attempts: Int,
    val questionsAnswered: Int,
    val correct: Int,
    val accuracy: Int?,
    val bestAccuracy: Int?,
    val lastAttemptAt: String?,
    val byType: List<ModuleTypeAccuracy>,
    val unseenCount: Int,
    val flaggedCount: Int,
)

fun computeModuleAnalytics(
    moduleId: String,
    attempts: List<QuizAttempt>,
    qStats: Map<String, QuestionStat>,
): ModuleAnalytics {
    val mod = Bank.moduleById(moduleId)
    val modAttempts = attempts.filter {
        (it.kind == QuizModeKind.module || it.kind == QuizModeKind.module_type) && it.moduleId == moduleId
    }
    val correct = modAttempts.sumOf { it.correctCount }
    val answered = modAttempts.sumOf { it.totalQuestions }
    val modIds = mod?.questions?.map { it.id }?.toSet() ?: emptySet()
    val byType = QuestionType.entries.map { t ->
        var a = 0; var c = 0
        for ((qid, s) in qStats) {
            if (qid !in modIds) continue
            if (Bank.questionsById[qid]?.type != t) continue
            a += s.seen; c += s.correct
        }
        ModuleTypeAccuracy(t, a, c, if (a > 0) Math.round(c * 100f / a) else null)
    }
    return ModuleAnalytics(
        attempts = modAttempts.size,
        questionsAnswered = answered,
        correct = correct,
        accuracy = if (answered > 0) Math.round(correct * 100f / answered) else null,
        bestAccuracy = modAttempts.maxOfOrNull { it.accuracy },
        lastAttemptAt = modAttempts.firstOrNull()?.completedAt,
        byType = byType,
        unseenCount = mod?.questions?.count { it.id !in qStats } ?: 0,
        flaggedCount = mod?.flaggedCount ?: 0,
    )
}
