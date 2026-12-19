package com.anonyoumss.gatver.ui

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import com.anonyoumss.gatver.data.*
import kotlinx.serialization.json.Json
import java.io.File
import java.time.Instant

private val backupJson = Json { encodeDefaults = true; explicitNulls = false; prettyPrint = true }

fun buildBackupJson(app: GatAppState): String = buildString {
    append("{\n")
    append("  \"profile\": ${backupJson.encodeToString(UserProfile.serializer(), app.profile ?: UserProfile())},\n")
    append("  \"attempts\": ${backupJson.encodeToString(
        kotlinx.serialization.builtins.ListSerializer(QuizAttempt.serializer()), app.attempts)},\n")
    append("  \"mistakes\": ${backupJson.encodeToString(
        kotlinx.serialization.builtins.ListSerializer(MistakeRecord.serializer()), app.mistakes.values.toList())},\n")
    append("  \"plan\": ${app.plan?.let { backupJson.encodeToString(StudyPlan.serializer(), it) } ?: "null"},\n")
    append("  \"exportedAt\": \"${Instant.now()}\"\n")
    append("}")
}

fun exportBackup(context: Context, app: GatAppState) {
    val file = File(context.cacheDir, "gatver-backup.json")
    file.writeText(buildBackupJson(app))
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "application/json"
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, "Export GATVer backup"))
}
