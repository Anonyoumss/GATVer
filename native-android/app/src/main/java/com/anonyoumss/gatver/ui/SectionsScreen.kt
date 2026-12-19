package com.anonyoumss.gatver.ui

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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.quiz.buildPart24

/** Official 24-question ETEC verbal sections. */
@Composable
fun SectionsScreen(app: GatAppState) {
    val timed = app.settings.timedMode
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Column {
                Text("GAT Sections",
                    style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text("24-question parts matching the official ETEC verbal format",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        items(14) { i ->
            Card(
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp))
                    .clickable { app.startQuiz(buildPart24(i, timed)) },
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    MaterialIcon(Icons.byName("school") ?: 0,
                        tint = MaterialTheme.colorScheme.primary, sizeSp = 26)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Verbal Part ${i + 1}", fontWeight = FontWeight.SemiBold)
                        Text("24 questions · ${if (timed) "24 min" else "Untimed"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    MaterialIcon(Icons.byName("play_arrow") ?: 0,
                        tint = MaterialTheme.colorScheme.primary, sizeSp = 20)
                }
            }
        }
    }
}
