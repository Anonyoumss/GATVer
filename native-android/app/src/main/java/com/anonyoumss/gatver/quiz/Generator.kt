package com.anonyoumss.gatver.quiz

import com.anonyoumss.gatver.data.*

private fun nowId(prefix: String) = "$prefix-${System.currentTimeMillis()}"

private fun passageMapFor(mod: GatModule): Map<String, Passage> =
    mod.passages.associateBy { it.id }

/** Only passages actually referenced by the session's questions. */
private fun passageMapForQuestions(questions: List<Question>): Map<String, Passage> {
    val ids = questions.mapNotNull { it.passageId }.toSet()
    return Bank.allPassagesById.filterKeys { it in ids }
}

fun buildModuleQuiz(moduleId: String, timed: Boolean, typeFilter: QuestionType? = null): QuizSession {
    val mod = Bank.moduleById(moduleId)
        ?: throw IllegalArgumentException("Module not found: $moduleId")
    val questions = if (typeFilter != null) mod.questions.filter { it.type == typeFilter } else mod.questions
    return QuizSession(
        id = "mod-${mod.number}-${typeFilter ?: "all"}-${System.currentTimeMillis()}",
        title = if (typeFilter != null)
            "Module ${mod.number}: ${Bank.typeLabel(typeFilter)}"
        else "Module ${mod.number}: ${mod.title}",
        subtitle = "${questions.size} questions · ${if (timed) "Timed (1 min/Q)" else "Untimed"}",
        kind = if (typeFilter != null) QuizModeKind.module_type else QuizModeKind.module,
        moduleId = mod.id,
        typeFilter = typeFilter,
        timed = timed,
        secondsPerQuestion = 60,
        questions = questions,
        passages = passageMapFor(mod),
    )
}

/** Pick reading questions grouped by passage so no passage is read for 1 question. */
private fun pickGroupedReading(
    readings: List<Question>,
    startIdx: Int,
    targetCount: Int,
): List<Question> {
    val poolByPassage = LinkedHashMap<String, MutableList<Question>>()
    val passageIds = mutableListOf<String>()
    for (q in readings) {
        val pid = q.passageId ?: "none"
        if (!poolByPassage.containsKey(pid)) {
            poolByPassage[pid] = mutableListOf()
            passageIds.add(pid)
        }
        poolByPassage[pid]!!.add(q)
    }
    val picked = mutableListOf<Question>()
    var cursor = if (passageIds.isEmpty()) 0 else startIdx % passageIds.size
    var visited = 0
    while (picked.size < targetCount && visited < passageIds.size) {
        val pQuestions = poolByPassage[passageIds[cursor]] ?: emptyList()
        if (pQuestions.isNotEmpty()) {
            val remaining = targetCount - picked.size
            when {
                pQuestions.size <= remaining + 1 -> picked.addAll(pQuestions)
                picked.isEmpty() -> picked.addAll(pQuestions.take(remaining))
            }
        }
        cursor = (cursor + 1) % passageIds.size
        visited++
    }
    return picked.take(targetCount)
}

private fun takeSlice(arr: List<Question>, count: Int, offset: Int): List<Question> {
    val out = mutableListOf<Question>()
    for (i in 0 until count) out.add(arr[(offset + i) % arr.size])
    return out
}

fun buildPart24(partIndex: Int, timed: Boolean): QuizSession {
    val all = Bank.allQuestions
    val analogies = all.filter { it.type == QuestionType.analogy }
    val completions = all.filter { it.type == QuestionType.sentence_completion }
    val errors = all.filter { it.type == QuestionType.contextual_error }
    val readings = all.filter { it.type == QuestionType.reading }

    val questions = takeSlice(analogies, 8, partIndex * 8) +
        takeSlice(completions, 3, partIndex * 3) +
        takeSlice(errors, 4, partIndex * 4) +
        pickGroupedReading(readings, partIndex * 2, 9)

    return QuizSession(
        id = "part24-${partIndex + 1}-${System.currentTimeMillis()}",
        title = "GAT Verbal Part ${partIndex + 1}",
        subtitle = "24 questions · Official ETEC distribution · ${if (timed) "24 min" else "Untimed"}",
        kind = QuizModeKind.part24,
        partIndex = partIndex + 1,
        timed = timed,
        secondsPerQuestion = 60,
        questions = questions,
        passages = passageMapForQuestions(questions),
    )
}

fun buildMock48(mockIndex: Int, timed: Boolean): QuizSession {
    val all = Bank.allQuestions
    val analogies = all.filter { it.type == QuestionType.analogy }
    val completions = all.filter { it.type == QuestionType.sentence_completion }
    val errors = all.filter { it.type == QuestionType.contextual_error }
    val readings = all.filter { it.type == QuestionType.reading }

    val questions = takeSlice(analogies, 16, mockIndex * 16) +
        takeSlice(completions, 6, mockIndex * 6) +
        takeSlice(errors, 8, mockIndex * 8) +
        pickGroupedReading(readings, mockIndex * 4, 18)

    return QuizSession(
        id = "mock48-${mockIndex + 1}-${System.currentTimeMillis()}",
        title = "Full Verbal Mock Test ${mockIndex + 1}",
        subtitle = "48 questions · ${if (timed) "48 min" else "Untimed"}",
        kind = QuizModeKind.mock48,
        mockIndex = mockIndex + 1,
        timed = timed,
        secondsPerQuestion = 60,
        questions = questions,
        passages = passageMapForQuestions(questions),
    )
}

fun buildMistakeQuiz(questionIds: List<String>, timed: Boolean, repeatOnly: Boolean): QuizSession {
    val questions = questionIds.mapNotNull { Bank.questionsById[it] }
    return QuizSession(
        id = "mistakes-${if (repeatOnly) "repeat" else "all"}-${System.currentTimeMillis()}",
        title = if (repeatOnly) "Repeat Mistakes Review" else "Mistake Notebook Quiz",
        subtitle = "${questions.size} questions · ${if (timed) "Timed (1 min/Q)" else "Untimed"}",
        kind = QuizModeKind.mistakes,
        timed = timed,
        secondsPerQuestion = 60,
        questions = questions,
        passages = passageMapForQuestions(questions),
    )
}

fun buildRetakeSession(attempt: QuizAttempt, timed: Boolean): QuizSession = when (attempt.kind) {
    QuizModeKind.module -> buildModuleQuiz(attempt.moduleId ?: "", timed)
    QuizModeKind.module_type -> buildModuleQuiz(attempt.moduleId ?: "", timed, attempt.typeFilter)
    QuizModeKind.part24 -> buildPart24(maxOf(0, (attempt.partIndex ?: 1) - 1), timed)
    QuizModeKind.mock48 -> buildMock48(maxOf(0, (attempt.mockIndex ?: 1) - 1), timed)
    QuizModeKind.mistakes, QuizModeKind.review -> buildMistakeQuiz(attempt.answers.keys.toList(), timed, false)
}

/** Test Night Review: weakest + least-practiced questions, 24 max. */
fun buildReviewQuiz(
    attempts: List<QuizAttempt>,
    mistakes: Map<String, MistakeRecord>,
    timed: Boolean,
): QuizSession {
    val stats = mutableMapOf<String, Pair<Int, Int>>() // id -> (seen, correct)
    for (attempt in attempts) {
        for ((qid, label) in attempt.answers) {
            val q = Bank.questionsById[qid] ?: continue
            val (seen, correct) = stats[qid] ?: (0 to 0)
            stats[qid] = (seen + 1) to (correct + if (label == q.correctLabel) 1 else 0)
        }
    }
    val scored = Bank.allQuestions.map { q ->
        val (seen, correct) = stats[q.id] ?: (0 to 0)
        val miss = mistakes[q.id]?.missCount ?: 0
        val accuracy = if (seen > 0) correct.toDouble() / seen else 0.0
        val score = miss * 3.0 +
            (if (seen > 0) (1 - accuracy) * 2 else 0.0) +
            maxOf(0, 3 - seen) * 0.8 +
            (if (q.flagged) 0.5 else 0.0)
        Triple(q, score, seen)
    }.sortedWith(compareByDescending<Triple<Question, Double, Int>> { it.second }.thenBy { it.first.number })
    val picked = scored.take(24).map { it.first }
    return QuizSession(
        id = "review-${System.currentTimeMillis()}",
        title = "Test Night Review",
        subtitle = "${picked.size} questions · weakest + least practiced · ${if (timed) "Timed (1 min/Q)" else "Untimed"}",
        kind = QuizModeKind.review,
        timed = timed,
        secondsPerQuestion = 60,
        questions = picked,
        passages = passageMapForQuestions(picked),
    )
}
