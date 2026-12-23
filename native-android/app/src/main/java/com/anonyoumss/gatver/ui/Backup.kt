package com.anonyoumss.gatver.ui

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.anonyoumss.gatver.data.*
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.time.Instant

private val backupJson = Json { encodeDefaults = true; explicitNulls = false; prettyPrint = true }

/**
 * Produces the same ExportBundle shape the web app writes, so a single
 * GitHub Gist works for web, AppImage, and Android:
 * { version: 2, exportedAt, profile, attempts, mistakes: {qid: record}, plan, pausedQuizzes }
 */
fun buildBackupJson(app: GatAppState): String = buildString {
    append("{\n")
    append("  \"version\": 2,\n")
    append("  \"exportedAt\": \"${Instant.now()}\",\n")
    append("  \"profile\": ${backupJson.encodeToString(UserProfile.serializer(), app.profile ?: UserProfile())},\n")
    append("  \"attempts\": ${backupJson.encodeToString(app.attempts)},\n")
    append("  \"mistakes\": ${backupJson.encodeToString(app.mistakes)},\n")
    append("  \"plan\": ${app.plan?.let { backupJson.encodeToString(it) } ?: "null"},\n")
    append("  \"pausedQuizzes\": ${backupJson.encodeToString(app.pausedQuizzes)}\n")
    append("}")
}

fun exportBackup(context: Context, app: GatAppState) {
    val file = File(context.cacheDir, "gatver-backup.json")
    file.writeText(buildBackupJson(app))
    shareFile(context, file, "application/json", "Export GATVer backup")
}

/** Renders the mistake notebook as a self-contained offline HTML file. */
fun exportMistakesHtml(context: Context, app: GatAppState) {
    val esc = { s: String -> s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;") }
    val sb = StringBuilder()
    sb.append("""<!DOCTYPE html><html><head><meta charset="utf-8"><title>GATVer Mistakes</title>
<style>
body{font-family:system-ui,sans-serif;max-width:820px;margin:24px auto;padding:0 16px;color:#1c1b1f;background:#fdf8ff}
h1{color:#006874}h2{color:#4a4458;margin-top:32px}
.card{background:#fff;border:1px solid #e6dbe8;border-radius:16px;padding:16px;margin:12px 0}
.chip{display:inline-block;background:#e8def8;color:#21005d;border-radius:999px;padding:2px 10px;font-size:12px;margin-right:6px}
.correct{color:#146c2e;font-weight:700}.wrong{color:#b3261e;font-weight:700}
.choice{display:block;padding:6px 10px;border-radius:10px;margin:4px 0;background:#f3edf7}
.choice.correct{background:#c4eed0}.choice.wrong{background:#ffdad6}
.note{color:#6750a4;font-size:14px;font-style:italic}
</style></head><body>
<h1>GATVer — Mistake Notebook</h1>
<p>${app.mistakes.size} unique missed questions · exported ${Instant.now().toString().take(10)}</p>
""")
    app.mistakes.values.sortedByDescending { it.missCount }.forEach { m ->
        val q = Bank.questionsById[m.questionId] ?: return@forEach
        val mod = Bank.moduleById(q.moduleId)
        sb.append("<div class=\"card\">")
        sb.append("<span class=\"chip\">Missed ${m.missCount}×</span>")
        sb.append("<span class=\"chip\">${esc(mod?.let { "M${it.number} ${it.nickname ?: it.title}" } ?: q.moduleId)}</span>")
        sb.append("<span class=\"chip\">${esc(Bank.typeLabel(q.type))}</span>")
        if (q.note != null) sb.append("<p class=\"note\">⚑ ${esc(q.note)}</p>")
        sb.append("<p><b>Q:</b> ${esc(q.promptText.take(600))}</p>")
        q.choices.forEach { ch ->
            val cls = when {
                ch.label == q.correctLabel -> "choice correct"
                ch.label == m.lastSelectedLabel -> "choice wrong"
                else -> "choice"
            }
            sb.append("<span class=\"$cls\"><b>${ch.label}.</b> ${esc(ch.text)}" +
                (if (ch.label == q.correctLabel) " ✓" else "") + "</span>")
        }
        q.relationship?.let { sb.append("<p><b>Relationship:</b> ${esc(it.take(300))}</p>") }
        sb.append("</div>")
    }
    sb.append("</body></html>")
    val file = File(context.cacheDir, "gatver-mistakes.html")
    file.writeText(sb.toString())
    shareFile(context, file, "text/html", "Export mistakes (HTML)")
}

private fun shareFile(context: Context, file: File, mime: String, title: String) {
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = mime
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, title))
}
