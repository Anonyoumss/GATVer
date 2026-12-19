package com.anonyoumss.gatver.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.ai.testAiConnection
import com.anonyoumss.gatver.data.*
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json

private val GEMINI_MODELS = listOf(
    "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3-flash-preview",
    "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-neon", "gemini-4-carbon",
    "gemini-4-argon (deprecated)", "gemini-2.5-flash", "gemini-2.5-pro", "gemini-1.5-flash",
)
private val OPENAI_MODELS = listOf("gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "o4-mini")

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(app: GatAppState) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var settings by remember { mutableStateOf(app.settings) }
    var nameInput by remember { mutableStateOf(app.profile?.displayName ?: "") }
    var aiKey by remember { mutableStateOf(settings.aiApiKey) }
    var testResult by remember { mutableStateOf<String?>(null) }
    var testing by remember { mutableStateOf(false) }
    var importMsg by remember { mutableStateOf<String?>(null) }
    var gistToken by remember { mutableStateOf(settings.githubToken) }
    var gistId by remember { mutableStateOf(settings.githubGistId) }
    var syncMsg by remember { mutableStateOf<String?>(null) }
    var syncLoading by remember { mutableStateOf(false) }

    fun persist() { app.saveSettings(settings) }

    val importLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            importMsg = try {
                val text = context.contentResolver.openInputStream(uri)?.bufferedReader()?.readText() ?: ""
                importBackup(context, app, text)
                "Backup imported successfully."
            } catch (e: Exception) { "Import failed: ${e.message}" }
            app.refresh()
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text("Settings", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }

        // Appearance
        item {
            SettingsCard("Appearance", "palette") {
                Text("Theme", style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ThemeMode.entries.forEach { t ->
                        FilterChip(selected = settings.theme == t, onClick = {
                            settings = settings.copy(theme = t); persist()
                        }, label = { Text(when (t) {
                            ThemeMode.system -> "System"; ThemeMode.light -> "Light"; ThemeMode.dark -> "Dark"
                        }) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text("Palette", style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ColorPalette.entries.forEach { p ->
                        FilterChip(selected = settings.palette == p, onClick = {
                            settings = settings.copy(palette = p); persist()
                        }, label = { Text(when (p) {
                            ColorPalette.teal -> "Teal"; ColorPalette.ocean -> "Ocean"; ColorPalette.slate -> "Slate"
                        }) })
                    }
                }
            }
        }

        // Quiz defaults
        item {
            SettingsCard("Quiz Defaults", "timer") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Timed mode", fontWeight = FontWeight.Medium)
                        Text("1 minute per question, auto-pause when idle",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = settings.timedMode, onCheckedChange = {
                        settings = settings.copy(timedMode = it); persist()
                    })
                }
            }
        }

        // Profile
        item {
            SettingsCard("Profile", "person") {
                OutlinedTextField(
                    value = nameInput,
                    onValueChange = { nameInput = it },
                    label = { Text("Display name (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(top = 8.dp)) {
                    OutlinedButton(onClick = {
                        val p = app.profile ?: UserProfile(createdAt = java.time.Instant.now().toString())
                        app.profile = p.copy(displayName = nameInput.ifBlank { null })
                        app.store.profile = app.profile
                    }) { Text("Save") }
                    Text("Device: ${app.store.deviceId()}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.align(Alignment.CenterVertically))
                }
            }
        }

        // AI
        item {
            SettingsCard("AI Features", "auto_awesome") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AiProvider.entries.forEach { p ->
                        FilterChip(selected = settings.aiProvider == p, onClick = {
                            settings = settings.copy(aiProvider = p,
                                aiModel = if (p == AiProvider.gemini) "gemini-4-hydrogen" else "gpt-4o-mini")
                            persist()
                        }, label = { Text(if (p == AiProvider.gemini) "Gemini" else "OpenAI") })
                    }
                }
                Spacer(Modifier.height(8.dp))
                val models = if (settings.aiProvider == AiProvider.gemini) GEMINI_MODELS else OPENAI_MODELS
                var modelExpanded by remember { mutableStateOf(false) }
                ExposedDropdownMenuBox(expanded = modelExpanded, onExpandedChange = { modelExpanded = it }) {
                    OutlinedTextField(
                        value = settings.aiModel,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Model") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(modelExpanded) },
                        modifier = Modifier.fillMaxWidth().menuAnchor(),
                    )
                    ExposedDropdownMenu(expanded = modelExpanded, onDismissRequest = { modelExpanded = false }) {
                        models.forEach { m ->
                            DropdownMenuItem(text = { Text(m) }, onClick = {
                                settings = settings.copy(aiModel = m); persist(); modelExpanded = false
                            })
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = aiKey,
                    onValueChange = { aiKey = it },
                    label = { Text("API key (stored locally only)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                    Button(onClick = {
                        settings = settings.copy(aiApiKey = aiKey.trim()); persist()
                    }) { Text("Save Key") }
                    OutlinedButton(
                        onClick = {
                            testing = true; testResult = null
                            scope.launch {
                                testResult = testAiConnection(settings.copy(aiApiKey = aiKey.trim()))
                                    ?: "Connection OK"
                                testing = false
                            }
                        },
                        enabled = !testing && aiKey.isNotBlank(),
                    ) {
                        if (testing) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        else Text("Test")
                    }
                }
                testResult?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall,
                        color = if (it == "Connection OK") MaterialTheme.colorScheme.primary
                        else MaterialTheme.colorScheme.error,
                        modifier = Modifier.padding(top = 6.dp))
                }
            }
        }

        // Backup
        item {
            SettingsCard("Backup & Sync", "download") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { exportBackup(context, app) }, modifier = Modifier.weight(1f)) {
                        MaterialIcon(Icons.byName("download") ?: 0, sizeSp = 18)
                        Spacer(Modifier.width(6.dp))
                        Text("Export")
                    }
                    OutlinedButton(onClick = { importLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) },
                        modifier = Modifier.weight(1f)) {
                        MaterialIcon(Icons.byName("upload") ?: 0, sizeSp = 18)
                        Spacer(Modifier.width(6.dp))
                        Text("Import")
                    }
                }
                importMsg?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 6.dp))
                }
                Spacer(Modifier.height(8.dp))
                Text("Data stays on this device. Export creates a single gatver-backup.json with profile, streak, history, mistakes, and plan.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        // GitHub Gist sync
        item {
            SettingsCard("Cloud Sync", "sync") {
                OutlinedTextField(
                    value = gistToken,
                    onValueChange = { gistToken = it },
                    label = { Text("GitHub token (gist scope)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = gistId,
                    onValueChange = { gistId = it },
                    label = { Text("Gist ID (leave empty to create)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                    Button(onClick = {
                        settings = settings.copy(githubToken = gistToken.trim(), githubGistId = gistId.trim())
                        persist()
                    }, modifier = Modifier.weight(1f)) { Text("Save") }
                    OutlinedButton(
                        onClick = {
                            if (gistToken.isBlank()) { syncMsg = "Add a GitHub token first."; return@OutlinedButton }
                            syncLoading = true; syncMsg = null
                            scope.launch {
                                val res = com.anonyoumss.gatver.sync.gistUpload(
                                    gistToken.trim(), gistId.trim(), buildBackupJson(app))
                                res.onSuccess { id ->
                                    gistId = id
                                    settings = settings.copy(githubToken = gistToken.trim(), githubGistId = id)
                                    persist()
                                    syncMsg = "Backup uploaded to gist $id"
                                }
                                res.onFailure { syncMsg = "Upload failed: ${it.message}" }
                                syncLoading = false
                            }
                        },
                        enabled = !syncLoading,
                        modifier = Modifier.weight(1f),
                    ) {
                        if (syncLoading) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        else MaterialIcon(Icons.byName("upload") ?: 0, sizeSp = 16)
                        Spacer(Modifier.width(4.dp))
                        Text("Upload")
                    }
                    OutlinedButton(
                        onClick = {
                            if (gistToken.isBlank() || gistId.isBlank()) { syncMsg = "Need token + gist ID to download."; return@OutlinedButton }
                            syncLoading = true; syncMsg = null
                            scope.launch {
                                val res = com.anonyoumss.gatver.sync.gistDownload(gistToken.trim(), gistId.trim())
                                res.onSuccess { content ->
                                    try {
                                        importBackup(context, app, content)
                                        app.refresh()
                                        syncMsg = "Backup downloaded and imported."
                                    } catch (e: Exception) { syncMsg = "Import failed: ${e.message}" }
                                }
                                res.onFailure { syncMsg = "Download failed: ${it.message}" }
                                syncLoading = false
                            }
                        },
                        enabled = !syncLoading,
                        modifier = Modifier.weight(1f),
                    ) {
                        MaterialIcon(Icons.byName("download") ?: 0, sizeSp = 16)
                        Spacer(Modifier.width(4.dp))
                        Text("Download")
                    }
                }
                syncMsg?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 6.dp))
                }
            }
        }

        // About
        item {
            SettingsCard("About", "info") {
                Text("GATVer ${appVersion(context)}", fontWeight = FontWeight.Medium)
                Text("${Bank.allQuestions.size} questions across ${Bank.modules.size} modules · 100% offline",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun SettingsCard(title: String, icon: String? = null, content: @Composable ColumnScope.() -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (icon != null) {
                    MaterialIcon(Icons.byName(icon) ?: 0, sizeSp = 20,
                        tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(8.dp))
                }
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(10.dp))
            content()
        }
    }
}

private fun appVersion(context: Context): String = try {
    val pInfo = context.packageManager.getPackageInfo(context.packageName, 0)
    pInfo.versionName ?: "1.0"
} catch (e: Exception) { "1.0" }

fun importBackup(context: Context, app: GatAppState, text: String) {
    val json = Json { ignoreUnknownKeys = true; explicitNulls = false }
    val root = json.parseToJsonElement(text)
    val obj = root as? kotlinx.serialization.json.JsonObject ?: throw IllegalArgumentException("Invalid backup file")
    obj["profile"]?.let {
        app.profile = json.decodeFromJsonElement(UserProfile.serializer(), it)
        app.store.profile = app.profile
    }
    obj["attempts"]?.let {
        app.attempts = json.decodeFromJsonElement(
            kotlinx.serialization.builtins.ListSerializer(QuizAttempt.serializer()), it)
        app.store.attempts = app.attempts
    }
    obj["mistakes"]?.let {
        val list = json.decodeFromJsonElement(
            kotlinx.serialization.builtins.ListSerializer(MistakeRecord.serializer()), it)
        app.mistakes = list.associateBy { m -> m.questionId }
        app.store.mistakes = app.mistakes
    }
    obj["plan"]?.let {
        if (it is kotlinx.serialization.json.JsonNull) {
            app.plan = null; app.store.plan = null
        } else {
            app.plan = json.decodeFromJsonElement(StudyPlan.serializer(), it)
            app.store.plan = app.plan
        }
    }
}
