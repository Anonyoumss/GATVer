package com.anonyoumss.gatver.sync

import com.anonyoumss.gatver.data.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.time.Instant

private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; explicitNulls = false }

/** Store-based backup builder — same ExportBundle shape as the web app. */
fun buildBackupFromStore(store: Store): String {
    val profile = store.profile ?: UserProfile()
    return buildJsonObject {
        put("version", 2)
        put("exportedAt", Instant.now().toString())
        put("profile", json.encodeToJsonElement(UserProfile.serializer(), profile))
        put("attempts", json.encodeToJsonElement(store.attempts))
        put("mistakes", json.encodeToJsonElement(store.mistakes))
        store.plan?.let { put("plan", json.encodeToJsonElement(StudyPlan.serializer(), it)) }
            ?: put("plan", JsonNull)
        put("pausedQuizzes", json.encodeToJsonElement(store.pausedQuizzes))
    }.toString()
}

/** Parses a backup bundle (web or native shape) into store updates. */
private fun mergeBundle(store: Store, root: JsonObject): Boolean {
    var changed = false

    root["attempts"]?.let { el ->
        if (el is JsonArray) {
            val remote = runCatching {
                json.decodeFromJsonElement(
                    kotlinx.serialization.builtins.ListSerializer(QuizAttempt.serializer()), el)
            }.getOrNull() ?: return@let
            val seen = store.attempts.map { it.id }.toSet()
            val merged = store.attempts + remote.filter { it.id !in seen }
            if (merged.size != store.attempts.size) {
                store.attempts = merged.sortedByDescending { it.completedAt }
                changed = true
            }
        }
    }

    root["mistakes"]?.let { el ->
        val remote = mutableMapOf<String, MistakeRecord>()
        when (el) {
            is JsonObject -> for ((k, v) in el) {
                runCatching { remote[k] = json.decodeFromJsonElement(MistakeRecord.serializer(), v) }
            }
            is JsonArray -> runCatching {
                json.decodeFromJsonElement(
                    kotlinx.serialization.builtins.ListSerializer(MistakeRecord.serializer()), el)
                    .forEach { remote[it.questionId] = it }
            }
            else -> {}
        }
        val next = store.mistakes.toMutableMap()
        var mChanged = false
        for ((qid, m) in remote) {
            val cur = next[qid]
            if (cur == null || m.missCount > cur.missCount ||
                (m.missCount == cur.missCount && m.lastMissedAt > cur.lastMissedAt)
            ) { next[qid] = m; mChanged = true }
        }
        if (mChanged) { store.mistakes = next; changed = true }
    }

    root["plan"]?.let { el ->
        if (el !is JsonNull) {
            val remote = runCatching {
                json.decodeFromJsonElement(StudyPlan.serializer(), el)
            }.getOrNull()
            if (remote != null) {
                val cur = store.plan
                if (cur == null || (remote.createdAt) > (cur.createdAt)) {
                    store.plan = remote
                    changed = true
                }
            }
        }
    }

    root["profile"]?.let { el ->
        val remote = runCatching {
            json.decodeFromJsonElement(UserProfile.serializer(), el)
        }.getOrNull()
        if (remote != null) {
            val cur = store.profile
            val remoteScore = (remote.activeDates.size) * 1000 + remote.streakDays
            val curScore = ((cur?.activeDates?.size) ?: 0) * 1000 + (cur?.streakDays ?: 0)
            if (remoteScore > curScore) { store.profile = remote; changed = true }
        }
    }

    root["pausedQuizzes"]?.let { el ->
        if (el is JsonArray) {
            val remote = runCatching {
                json.decodeFromJsonElement(
                    kotlinx.serialization.builtins.ListSerializer(PausedQuizState.serializer()), el)
            }.getOrNull() ?: return@let
            val seen = store.pausedQuizzes.map { it.session.id }.toSet()
            val merged = remote.filter { it.session.id !in seen } + store.pausedQuizzes
            if (merged.size != store.pausedQuizzes.size) {
                store.pausedQuizzes = merged
                changed = true
            }
        }
    }

    return changed
}

/**
 * Two-way Gist sync: download → merge remote into the store → upload the
 * merged state. Safe to call repeatedly; unchanged data is cheap.
 */
suspend fun syncWithGist(store: Store): Result<Boolean> = withContext(Dispatchers.IO) {
    val s = store.settings
    val token = s.githubToken.trim()
    val gistId = s.githubGistId.trim()
    if (token.isEmpty() || gistId.isEmpty()) return@withContext Result.success(false)
    try {
        val dl = gistDownload(token, gistId)
        var pulled = false
        dl.onSuccess { content ->
            runCatching {
                val root = json.parseToJsonElement(content).jsonObject
                pulled = mergeBundle(store, root)
            }
        }
        val up = gistUpload(token, gistId, buildBackupFromStore(store))
        up.fold(
            onSuccess = { Result.success(pulled) },
            onFailure = { e ->
                // Upload failed but pull may still have helped — report partial.
                if (pulled) Result.success(true) else Result.failure(e)
            },
        )
    } catch (e: Exception) {
        Result.failure(e)
    }
}
