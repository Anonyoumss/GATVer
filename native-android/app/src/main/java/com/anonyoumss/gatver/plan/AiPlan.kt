package com.anonyoumss.gatver.plan

import com.anonyoumss.gatver.ai.callAi
import com.anonyoumss.gatver.data.*
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter

private val DATE_FMT = DateTimeFormatter.ISO_LOCAL_DATE

/** Extracts a JSON array from an LLM response, tolerating prose/markdown wrappers. */
private fun extractJsonArray(raw: String): JSONArray? {
    val text = raw.replace(Regex("```(?:json)?", RegexOption.IGNORE_CASE), "").trim()
    try {
        val direct = org.json.JSONTokener(text).nextValue()
        if (direct is JSONArray) return direct
    } catch (_: Exception) {}
    val start = text.indexOf('[')
    val end = text.lastIndexOf(']')
    if (start == -1 || end <= start) return null
    return try {
        JSONArray(text.substring(start, end + 1))
    } catch (_: Exception) {
        // truncated tail: cut at last complete object
        val slice = text.substring(start, end + 1)
        val lastBrace = slice.lastIndexOf('}')
        if (lastBrace > 0) {
            try { JSONArray(slice.substring(0, lastBrace + 1) + "]") } catch (_: Exception) { null }
        } else null
    }
}

/**
 * AI-tailored study plan. The prompt states today's date, the plan start
 * date and the exam date explicitly so the model can't assume the wrong
 * year, and asks for tasks covering the whole period.
 */
suspend fun generateAiStudyPlan(
    settings: AppSettings,
    examDateISO: String,
    dailyHours: Int,
    attempts: List<QuizAttempt>,
    mistakes: Map<String, MistakeRecord>,
    startDateISO: String? = null,
): StudyPlan {
    val startISO = startDateISO ?: LocalDate.now().format(DATE_FMT)
    val base = generateStudyPlan(examDateISO, dailyHours, attempts, mistakes, startISO)
    val totalDays = base.tasks.maxOfOrNull { it.dayIndex } ?: 3
    val todayISO = LocalDate.now().format(DATE_FMT)
    val repeatMistakes = mistakes.values.count { it.missCount >= 2 }

    val prompt = """
You are a GAT Verbal study coach. Today is $todayISO. The student's study plan starts on $startISO and their exam is on $examDateISO — that is $totalDays study days in total.

Student state: {"today":"$todayISO","planStartDate":"$startISO","examDate":"$examDateISO","totalPlanDays":$totalDays,"dailyHours":$dailyHours,"completedAttempts":${attempts.size},"totalMistakes":${mistakes.size},"repeatMistakes":$repeatMistakes}

Return a JSON array of study task objects covering the WHOLE plan period — schedule tasks on every study day from day 1 through day $totalDays, prioritizing weak areas early. Fields: dayIndex (integer, 1 = $startISO, $totalDays = $examDateISO), title (string), kind ("module"|"part24"|"mock48"|"mistakes"), targetId (string, e.g. "mod-1" or "1"), estimatedMinutes (number). Aim for roughly ${minOf(totalDays, 60)} tasks total — do NOT stop after a few days. Return ONLY a valid JSON array, no markdown, no commentary.
""".trimIndent()

    val raw = try {
        callAi(settings, prompt)
    } catch (e: Exception) {
        return base
    }
    val arr = extractJsonArray(raw) ?: return base
    if (arr.length() == 0) return base

    val start = LocalDate.parse(startISO, DATE_FMT)
    val tasks = mutableListOf<StudyTask>()
    for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        val dayIdx = o.optInt("dayIndex", 1).coerceIn(1, totalDays)
        val date = start.plusDays((dayIdx - 1).toLong()).format(DATE_FMT)
        tasks.add(StudyTask(
            id = "ai-task-$i-${System.currentTimeMillis()}",
            dayIndex = dayIdx,
            dateISO = date,
            title = o.optString("title", "Study task"),
            kind = o.optString("kind", "module"),
            targetId = o.optString("targetId", "mod-1"),
            estimatedMinutes = o.optInt("estimatedMinutes", 35),
            completed = false,
        ))
    }
    if (tasks.isEmpty()) return base
    return base.copy(generatedBy = "ai", tasks = tasks.sortedBy { it.dayIndex })
}
