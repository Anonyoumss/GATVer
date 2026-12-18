package com.anonyoumss.gatver.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import com.anonyoumss.gatver.data.ColorPalette
import com.anonyoumss.gatver.data.ThemeMode

data class PaletteColors(
    val background: Color,
    val surface: Color,
    val surfaceContainer: Color,
    val surfaceContainerHigh: Color,
    val surfaceCard: Color,
    val onSurface: Color,
    val onSurfaceVariant: Color,
    val outline: Color,
    val outlineVariant: Color,
    val primary: Color,
    val onPrimary: Color,
    val primaryContainer: Color,
    val onPrimaryContainer: Color,
    val secondaryContainer: Color,
    val onSecondaryContainer: Color,
    val error: Color,
    val errorContainer: Color,
    val onErrorContainer: Color,
    val success: Color,
    val successContainer: Color,
    val onSuccessContainer: Color,
    val tertiaryContainer: Color,
    val onTertiaryContainer: Color,
)

object Palettes {
    val tealLight = PaletteColors(
        background = Color(0xFFF6F9F9), surface = Color(0xFFEDF3F3),
        surfaceContainer = Color(0xFFE2EBEB), surfaceContainerHigh = Color(0xFFD9E4E4),
        surfaceCard = Color(0xFFFFFFFF), onSurface = Color(0xFF0F1D1E),
        onSurfaceVariant = Color(0xFF45585A), outline = Color(0xFFC2D1D2),
        outlineVariant = Color(0xFFDBE5E5), primary = Color(0xFF00696D),
        onPrimary = Color(0xFFF3FAFD), primaryContainer = Color(0xFFBDECEF),
        onPrimaryContainer = Color(0xFF004F53), secondaryContainer = Color(0xFFCDE7E8),
        onSecondaryContainer = Color(0xFF0D3436), error = Color(0xFFA8363B),
        errorContainer = Color(0xFFF9DEDE), onErrorContainer = Color(0xFF601416),
        success = Color(0xFF146C43), successContainer = Color(0xFFC4EED7),
        onSuccessContainer = Color(0xFF0A3D24), tertiaryContainer = Color(0xFFF0DFAE),
        onTertiaryContainer = Color(0xFF584500),
    )
    val tealDark = PaletteColors(
        background = Color(0xFF0C1415), surface = Color(0xFF121D1E),
        surfaceContainer = Color(0xFF1A2A2C), surfaceContainerHigh = Color(0xFF223436),
        surfaceCard = Color(0xFF182628), onSurface = Color(0xFFE2EFEF),
        onSurfaceVariant = Color(0xFF9DB4B5), outline = Color(0xFF33484A),
        outlineVariant = Color(0xFF2A3D3F), primary = Color(0xFF59D2D7),
        onPrimary = Color(0xFF00363A), primaryContainer = Color(0xFF0F4A4E),
        onPrimaryContainer = Color(0xFFB8ECEE), secondaryContainer = Color(0xFF16393B),
        onSecondaryContainer = Color(0xFFC7E8E9), error = Color(0xFFFFB3B6),
        errorContainer = Color(0xFF5C2226), onErrorContainer = Color(0xFFFFDADC),
        success = Color(0xFF6FD89C), successContainer = Color(0xFF0F3A24),
        onSuccessContainer = Color(0xFFB8F5D4), tertiaryContainer = Color(0xFF4A3A12),
        onTertiaryContainer = Color(0xFFF5E3B0),
    )
    val oceanLight = tealLight.copy(
        background = Color(0xFFF4F7FA), surface = Color(0xFFE9EEF5),
        surfaceContainer = Color(0xFFDDE6F0), surfaceContainerHigh = Color(0xFFD2DEEB),
        surfaceCard = Color(0xFFFFFFFF), onSurface = Color(0xFF101A24),
        onSurfaceVariant = Color(0xFF44586C), outline = Color(0xFFBFCFDF),
        outlineVariant = Color(0xFFD4E0EC), primary = Color(0xFF0F5F8F),
        onPrimary = Color(0xFFF4F8FC), primaryContainer = Color(0xFFCDE6F7),
        onPrimaryContainer = Color(0xFF07344F), secondaryContainer = Color(0xFFD4E6F5),
        onSecondaryContainer = Color(0xFF0C3350), error = Color(0xFF9E2A2B),
        errorContainer = Color(0xFFF5DADA), onErrorContainer = Color(0xFF601416),
        success = Color(0xFF1B6B46), successContainer = Color(0xFFD3EBDF),
        onSuccessContainer = Color(0xFF0D3D24), tertiaryContainer = Color(0xFFEFE0C0),
        onTertiaryContainer = Color(0xFF5C4300),
    )
    val oceanDark = tealDark.copy(
        background = Color(0xFF0B1219), surface = Color(0xFF111C27),
        surfaceContainer = Color(0xFF1A2837), surfaceContainerHigh = Color(0xFF223244),
        surfaceCard = Color(0xFF15212E), onSurface = Color(0xFFE4EDF6),
        onSurfaceVariant = Color(0xFF9CB2C8), outline = Color(0xFF2C4056),
        outlineVariant = Color(0xFF24364A), primary = Color(0xFF7CC4F0),
        onPrimary = Color(0xFF06202F), primaryContainer = Color(0xFF123F5C),
        onPrimaryContainer = Color(0xFFC9E6FB), secondaryContainer = Color(0xFF173448),
        onSecondaryContainer = Color(0xFFCFE5F7), error = Color(0xFFFFB3B6),
        errorContainer = Color(0xFF5C2226), onErrorContainer = Color(0xFFFFDADC),
        success = Color(0xFF6FD89C), successContainer = Color(0xFF0F3A24),
        onSuccessContainer = Color(0xFFB8F5D4), tertiaryContainer = Color(0xFF453512),
        onTertiaryContainer = Color(0xFFF2E2B8),
    )
    val slateLight = tealLight.copy(
        background = Color(0xFFF6F5F1), surface = Color(0xFFEEECE5),
        surfaceContainer = Color(0xFFE3E0D5), surfaceContainerHigh = Color(0xFFD9D5C8),
        surfaceCard = Color(0xFFFDFCF9), onSurface = Color(0xFF1D1C19),
        onSurfaceVariant = Color(0xFF565349), outline = Color(0xFFC8C2B4),
        outlineVariant = Color(0xFFDDD8CA), primary = Color(0xFF2F5447),
        onPrimary = Color(0xFFF6F5F1), primaryContainer = Color(0xFFD2E3DA),
        onPrimaryContainer = Color(0xFF173027), secondaryContainer = Color(0xFFDFE9E1),
        onSecondaryContainer = Color(0xFF2C463A), error = Color(0xFF9E2A2B),
        errorContainer = Color(0xFFF5DADA), onErrorContainer = Color(0xFF601416),
        success = Color(0xFF1B6B46), successContainer = Color(0xFFD3EBDF),
        onSuccessContainer = Color(0xFF0D3D24), tertiaryContainer = Color(0xFFECE0C8),
        onTertiaryContainer = Color(0xFF55400A),
    )
    val slateDark = tealDark.copy(
        background = Color(0xFF131512), surface = Color(0xFF1B1E1B),
        surfaceContainer = Color(0xFF252925), surfaceContainerHigh = Color(0xFF2F342F),
        surfaceCard = Color(0xFF1E221E), onSurface = Color(0xFFE9ECE7),
        onSurfaceVariant = Color(0xFFA4AA9F), outline = Color(0xFF363C35),
        outlineVariant = Color(0xFF2D332C), primary = Color(0xFF7FCAAB),
        onPrimary = Color(0xFF0D231A), primaryContainer = Color(0xFF1F4536),
        onPrimaryContainer = Color(0xFFC8E9D9), secondaryContainer = Color(0xFF26382E),
        onSecondaryContainer = Color(0xFFD2E6D8), error = Color(0xFFFFB3B6),
        errorContainer = Color(0xFF5C2226), onErrorContainer = Color(0xFFFFDADC),
        success = Color(0xFF6FD89C), successContainer = Color(0xFF0F3A24),
        onSuccessContainer = Color(0xFFB8F5D4), tertiaryContainer = Color(0xFF40330F),
        onTertiaryContainer = Color(0xFFF0E2B6),
    )

    fun forPalette(p: ColorPalette, dark: Boolean): PaletteColors = when (p) {
        ColorPalette.teal -> if (dark) tealDark else tealLight
        ColorPalette.ocean -> if (dark) oceanDark else oceanLight
        ColorPalette.slate -> if (dark) slateDark else slateLight
    }
}

@Composable
fun GatTheme(
    palette: ColorPalette,
    themeMode: ThemeMode,
    content: @Composable () -> Unit,
) {
    val systemDark = isSystemInDarkTheme()
    val dark = when (themeMode) {
        ThemeMode.dark -> true
        ThemeMode.light -> false
        ThemeMode.system -> systemDark
    }
    val p = Palettes.forPalette(palette, dark)
    val scheme = if (dark) darkColorScheme(
        primary = p.primary, onPrimary = p.onPrimary,
        primaryContainer = p.primaryContainer, onPrimaryContainer = p.onPrimaryContainer,
        secondaryContainer = p.secondaryContainer, onSecondaryContainer = p.onSecondaryContainer,
        surface = p.surface, onSurface = p.onSurface,
        surfaceVariant = p.surfaceContainer, onSurfaceVariant = p.onSurfaceVariant,
        outline = p.outline, outlineVariant = p.outlineVariant,
        error = p.error, errorContainer = p.errorContainer, onErrorContainer = p.onErrorContainer,
        background = p.background,
    ) else lightColorScheme(
        primary = p.primary, onPrimary = p.onPrimary,
        primaryContainer = p.primaryContainer, onPrimaryContainer = p.onPrimaryContainer,
        secondaryContainer = p.secondaryContainer, onSecondaryContainer = p.onSecondaryContainer,
        surface = p.surface, onSurface = p.onSurface,
        surfaceVariant = p.surfaceContainer, onSurfaceVariant = p.onSurfaceVariant,
        outline = p.outline, outlineVariant = p.outlineVariant,
        error = p.error, errorContainer = p.errorContainer, onErrorContainer = p.onErrorContainer,
        background = p.background,
    )
    MaterialTheme(colorScheme = scheme, content = content)
}
