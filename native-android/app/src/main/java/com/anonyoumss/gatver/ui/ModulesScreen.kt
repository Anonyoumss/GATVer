package com.anonyoumss.gatver.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.*
import com.anonyoumss.gatver.stats.*

@Composable
fun ModulesScreen(app: GatAppState) {
    val stats = remember(app.attempts, app.mistakes) {
        computeModuleStats(app.attempts, app.mistakes)
    }
    val statById = stats.associateBy { it.moduleId }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Column {
                Text("Modules", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                Text("${Bank.modules.size} verbal modules — tap one for its story, stats and analytics.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        items(Bank.modules) { mod ->
            ModuleCard(app, mod, statById[mod.id])
        }
    }
}

@Composable
internal fun ModuleCard(app: GatAppState, mod: GatModule, st: ModuleStat?) {
    val statusColor = when (st?.status) {
        ModuleStatus.mastered -> MaterialTheme.colorScheme.primary
        ModuleStatus.good -> MaterialTheme.colorScheme.tertiary
        ModuleStatus.needs_review -> MaterialTheme.colorScheme.error
        ModuleStatus.retake -> MaterialTheme.colorScheme.error
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    Card(
        modifier = Modifier.fillMaxWidth().clickable { app.screen = Screen.ModuleDetail(mod.id) },
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(40.dp).clip(RoundedCornerShape(12.dp))
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("${mod.number}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                }
                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                    mod.nickname?.let {
                        Text(it, style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                    }
                    Text(mod.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        buildString {
                            append("${mod.questions.size} questions")
                            st?.let {
                                append(" · ")
                                append(if (it.lastAccuracy != null) "Last ${it.lastAccuracy}%" else "Not started")
                            }
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (st != null && st.status != ModuleStatus.unseen) {
                    AssistChip(
                        onClick = {},
                        label = { Text(statusLabel(st.status), style = MaterialTheme.typography.labelSmall) },
                        colors = AssistChipDefaults.assistChipColors(
                            containerColor = statusColor.copy(alpha = 0.15f),
                            labelColor = statusColor,
                        ),
                    )
                }
                Spacer(Modifier.width(4.dp))
                MaterialIcon(Icons.ChevronRight, tint = MaterialTheme.colorScheme.onSurfaceVariant, sizeSp = 20)
            }
        }
    }
}
