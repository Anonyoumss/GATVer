package com.anonyoumss.gatver.plan

import com.anonyoumss.gatver.data.*
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.UUID

private val DATE_FMT = DateTimeFormatter.ISO_LOCAL_DATE

fun generateStudyPlan(
    examDateISO: String,
    dailyHours: Int,
    attempts: List<QuizAttempt> = emptyList(),
    mistakes: Map<String, MistakeRecord> = emptyMap(),
    startDateISO: String? = null,
): StudyPlan {
    val start = startDateISO?.let { LocalDate.parse(it, DATE_FMT) } ?: LocalDate.now()
    val exam = LocalDate.parse(examDateISO, DATE_FMT)
    val totalDays = maxOf(3, java.time.temporal.ChronoUnit.DAYS.between(start, exam).toInt() + 1)

    val completedModuleCounts = mutableMapOf<String, Int>()
    for (att in attempts) {
        if (att.kind == QuizModeKind.module && att.moduleId != null) {
            completedModuleCounts[att.moduleId] = (completedModuleCounts[att.moduleId] ?: 0) + 1
        }
    }

    val tasks = mutableListOf<StudyTask>()
    fun assignDay(dayIdx: Int, item: StudyTask) {
        val clamped = dayIdx.coerceIn(0, totalDays - 1)
        tasks.add(item.copy(dayIndex = clamped + 1, dateISO = start.plusDays(clamped.toLong()).format(DATE_FMT)))
    }

    // Space Pass 1/2/3 evenly, never same module twice in a day
    val bandSize = maxOf(1, totalDays / 3)
    for (pass in 1..3) {
        val bandStart = (pass - 1) * bandSize
        Bank.modules.forEachIndexed { idx, mod ->
            val alreadyDone = (completedModuleCounts[mod.id] ?: 0) >= pass
            val dayOffset = (idx * bandSize) / Bank.modules.size
            assignDay(bandStart + dayOffset, StudyTask(
                id = "plan-mod-${mod.number}-p$pass",
                dayIndex = 0,
                title = "Module ${mod.number}: ${mod.title} (Pass $pass/3)",
                kind = "module",
                targetId = mod.id,
                passNumber = pass,
                estimatedMinutes = 45,
                completed = alreadyDone,
            ))
        }
    }

    for (i in 1..14) {
        val dayIdx = ((i - 1) * totalDays) / 14
        assignDay(dayIdx, StudyTask(
            id = "plan-part-$i", dayIndex = 0,
            title = "Official GAT Section $i (24 Questions)",
            kind = "part24", targetId = i.toString(), estimatedMinutes = 25,
        ))
    }

    for (i in 1..17) {
        val dayIdx = ((i - 1) * totalDays) / 17
        assignDay(dayIdx, StudyTask(
            id = "plan-mock-$i", dayIndex = 0,
            title = "Full Verbal Mock Test $i (48 Questions)",
            kind = "mock48", targetId = i.toString(), estimatedMinutes = 50,
        ))
    }

    val mistakeCount = mistakes.size
    if (mistakeCount > 0) {
        val reviewSlots = minOf(5, maxOf(1, (mistakeCount + 14) / 15))
        for (r in 1..reviewSlots) {
            val dayIdx = (r * totalDays) / (reviewSlots + 1)
            assignDay(dayIdx, StudyTask(
                id = "plan-mistakes-$r", dayIndex = 0,
                title = "Adaptive Mistake Review ($mistakeCount missed Qs)",
                kind = "mistakes", targetId = "all", estimatedMinutes = 20,
            ))
        }
    }

    return StudyPlan(
        startDate = start.format(DATE_FMT),
        examDate = examDateISO,
        dailyHours = dailyHours,
        createdAt = java.time.Instant.now().toString(),
        generatedBy = "spaced",
        tasks = tasks.sortedBy { it.dayIndex },
    )
}

fun autoCheckPlanTasks(plan: StudyPlan?, attempt: QuizAttempt): StudyPlan? {
    if (plan == null) return null
    var updated = false
    val tasks = plan.tasks.map { t ->
        if (t.completed || updated) return@map t
        val match = when (attempt.kind) {
            QuizModeKind.module -> t.kind == "module" && t.targetId == attempt.moduleId
            QuizModeKind.part24 -> t.kind == "part24" && t.targetId == (attempt.partIndex?.toString() ?: "")
            QuizModeKind.mock48 -> t.kind == "mock48" && t.targetId == (attempt.mockIndex?.toString() ?: "")
            QuizModeKind.mistakes -> t.kind == "mistakes"
            QuizModeKind.module_type, QuizModeKind.review -> false
        }
        if (match) {
            updated = true
            t.copy(completed = true)
        } else t
    }
    return if (updated) plan.copy(tasks = tasks) else plan
}
