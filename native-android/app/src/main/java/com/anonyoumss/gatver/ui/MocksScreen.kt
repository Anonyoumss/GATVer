package com.anonyoumss.gatver.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.anonyoumss.gatver.data.Bank
import com.anonyoumss.gatver.quiz.buildMock48
import com.anonyoumss.gatver.quiz.buildPart24

@Composable
fun MocksScreen(app: GatAppState) {
    val timed = app.settings.timedMode
    LazyVerticalGrid(
        columns = GridCells.Adaptive(minSize = 160.dp),
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(maxLineSpan) }) {
            Text("Official Format Tests",
                style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(bottom = 4.dp))
            Text("24-question parts match the ETEC section format · 48-question full mocks",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        items(14) { i ->
            ElevatedCard(onClick = { app.startQuiz(buildPart24(i, timed)) }) {
                Column(Modifier.padding(14.dp)) {
                    MaterialIcon(Icons.byName("school") ?: 0, tint = MaterialTheme.colorScheme.primary, sizeSp = 28)
                    Spacer(Modifier.height(8.dp))
                    Text("Verbal Part ${i + 1}", fontWeight = FontWeight.SemiBold)
                    Text("24 questions", style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }

        item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(maxLineSpan) }) {
            Text("Full Mock Exams",
                style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
        }

        items(17) { i ->
            ElevatedCard(onClick = { app.startQuiz(buildMock48(i, timed)) }) {
                Column(Modifier.padding(14.dp)) {
                    MaterialIcon(Icons.byName("rocket_launch") ?: 0, tint = MaterialTheme.colorScheme.tertiary, sizeSp = 28)
                    Spacer(Modifier.height(8.dp))
                    Text("Mock ${i + 1}", fontWeight = FontWeight.SemiBold)
                    Text("48 questions", style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}
