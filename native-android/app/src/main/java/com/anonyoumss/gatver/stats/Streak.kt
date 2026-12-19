package com.anonyoumss.gatver.stats

import com.anonyoumss.gatver.data.QuizAttempt
import com.anonyoumss.gatver.data.UserProfile
import java.time.LocalDate

/** Streak math — mirrors src/utils/streak.ts on web. */
object Streak {
    fun allActiveDates(profile: UserProfile?, attempts: List<QuizAttempt>): Set<String> {
        val dates = mutableSetOf<String>()
        profile?.activeDates?.forEach { dates.add(it.take(10)) }
        attempts.forEach { dates.add(it.completedAt.take(10)) }
        profile?.lastActiveDate?.let { dates.add(it.take(10)) }
        return dates
    }

    fun longestStreak(dates: Collection<String>): Int {
        val days = dates.mapNotNull {
            try { LocalDate.parse(it.take(10)) } catch (e: Exception) { null }
        }.distinct().sorted()
        var best = 0; var run = 0; var prev: LocalDate? = null
        for (d in days) {
            run = if (prev != null && d == prev!!.plusDays(1)) run + 1 else 1
            best = maxOf(best, run)
            prev = d
        }
        return best
    }

    fun currentStreak(dates: Collection<String>, today: LocalDate = LocalDate.now()): Int {
        val set = dates.map { it.take(10) }.toSet()
        var cursor = today
        if (cursor.toString() !in set) cursor = cursor.minusDays(1)
        if (cursor.toString() !in set) return 0
        var streak = 0
        while (cursor.toString() in set) {
            streak++
            cursor = cursor.minusDays(1)
        }
        return streak
    }

    fun recordActiveDay(profile: UserProfile, today: LocalDate = LocalDate.now()): UserProfile {
        val day = today.toString()
        val dates = (profile.activeDates + day).distinct().sorted()
        val all = allActiveDates(profile.copy(activeDates = dates), emptyList()) + day
        return profile.copy(
            activeDates = dates,
            streakDays = currentStreak(all, today),
            longestStreak = maxOf(profile.longestStreak, longestStreak(all)),
            lastActiveDate = day,
        )
    }
}
