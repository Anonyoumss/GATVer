package com.anonyoumss.gatver

import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.plan.generateStudyPlan
import com.anonyoumss.gatver.quiz.*
import com.anonyoumss.gatver.stats.*
import org.junit.Assert.*
import org.junit.BeforeClass
import org.junit.Test
import java.io.File
import java.io.FileReader

class BankSmokeTest {
    companion object {
        @BeforeClass
        @JvmStatic
        fun load() {
            val f = File("src/main/assets/gatBank.json")
            Bank.init(FileReader(if (f.exists()) f else File("app/src/main/assets/gatBank.json")))
        }
    }

    @Test
    fun bankLoads() {
        assertEquals(14, Bank.modules.size)
        assertEquals(799, Bank.allQuestions.size)
        assertTrue(Bank.allQuestions.all { it.correctLabel.isNotBlank() })
        assertTrue(Bank.allQuestions.all { it.choices.size >= 2 })
    }

    @Test
    fun moduleQuizSizes() {
        for (m in Bank.modules) {
            val s = buildModuleQuiz(m.id, timed = false)
            assertEquals(m.questions.size, s.questions.size)
            assertTrue(s.questions.all { it.moduleId == m.id })
        }
        val t = buildModuleQuiz("mod-1", timed = false, QuestionType.analogy)
        assertTrue(t.questions.all { it.type == QuestionType.analogy })
    }

    @Test
    fun part24AndMock48Sizes() {
        for (i in 0 until 14) {
            val p = buildPart24(i, timed = true)
            assertEquals("part $i", 24, p.questions.size)
            assertEquals(60, p.secondsPerQuestion)
        }
        for (i in 0 until 17) {
            val m = buildMock48(i, timed = true)
            assertEquals("mock $i", 48, m.questions.size)
        }
    }

    @Test
    fun readingGroupedByPassage() {
        val p = buildPart24(0, timed = false)
        val readings = p.questions.filter { it.type == QuestionType.reading }
        // no reading question should reference a passage not in session map
        readings.forEach { q ->
            assertNotNull("passage ${q.passageId} missing", q.passageId?.let { p.passages[it] })
        }
    }

    @Test
    fun statsCompute() {
        val attempts = Bank.modules.take(3).map { m ->
            val s = buildModuleQuiz(m.id, timed = false)
            QuizAttempt(
                id = "t-${m.id}", sessionId = s.id, title = s.title, kind = QuizModeKind.module,
                moduleId = m.id, startedAt = "", completedAt = "2025-01-01", durationSeconds = 60,
                totalQuestions = s.questions.size,
                correctCount = s.questions.size / 2,
                accuracy = 50,
                answers = s.questions.associate { it.id to "A" },
            )
        }
        val stats = computeModuleStats(attempts, emptyMap())
        assertEquals(14, stats.size)
        assertEquals(3, stats.count { it.attempts == 1 })
        assertEquals(50, stats.first { it.moduleId == "mod-1" }.lastAccuracy)
        val types = computeTypeStats(attempts, emptyMap())
        assertEquals(4, types.size)
    }

    @Test
    fun planGenerates() {
        val plan = generateStudyPlan(
            examDateISO = java.time.LocalDate.now().plusDays(30).toString(),
            dailyHours = 2,
        )
        assertTrue(plan.tasks.size >= 45) // 42 module passes + 14 parts + 17 mocks minimum minus overlaps
        assertTrue(plan.tasks.all { it.dayIndex >= 1 })
        assertTrue(plan.tasks.any { it.kind == "mock48" })
        assertTrue(plan.tasks.any { it.kind == "module" })
    }

    @Test
    fun mistakeQuiz() {
        val ids = Bank.allQuestions.take(5).map { it.id }
        val s = buildMistakeQuiz(ids, timed = false, repeatOnly = false)
        assertEquals(5, s.questions.size)
    }
}
