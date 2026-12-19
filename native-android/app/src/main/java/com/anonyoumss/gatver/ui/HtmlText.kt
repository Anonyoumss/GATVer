package com.anonyoumss.gatver.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle

/**
 * Minimal HTML -> AnnotatedString converter for question/passage HTML.
 * Handles: <u>/<ins> underline, <strong>/<b>, <em>/<i>, <br>, <p>, <span>, entities.
 * Strips everything else (tags become nothing; content preserved).
 */
fun htmlToAnnotated(
    html: String?,
    highlightRefs: Boolean = false,
    highlightColor: Color = Color.Unspecified,
): AnnotatedString {
    val input = html ?: return AnnotatedString("")
    return buildAnnotatedString {
        var i = 0
        val stack = mutableListOf<String>()
        fun currentStyle(): SpanStyle {
            var s = SpanStyle()
            for (tag in stack) {
                s = when (tag) {
                    "u", "ins" -> s.merge(SpanStyle(textDecoration = TextDecoration.Underline))
                    "strong", "b" -> s.merge(SpanStyle(fontWeight = FontWeight.Bold))
                    "em", "i" -> s.merge(SpanStyle(fontStyle = FontStyle.Italic))
                    "refword" -> {
                        s = s.merge(SpanStyle(textDecoration = TextDecoration.Underline))
                        if (highlightRefs) {
                            s = s.merge(SpanStyle(background = highlightColor, fontWeight = FontWeight.Bold))
                        }
                        s
                    }
                    else -> s
                }
            }
            return s
        }
        fun appendText(text: String) {
            withStyle(currentStyle()) { append(decodeEntities(text)) }
        }
        while (i < input.length) {
            val lt = input.indexOf('<', i)
            if (lt == -1) {
                appendText(input.substring(i))
                break
            }
            if (lt > i) appendText(input.substring(i, lt))
            val gt = input.indexOf('>', lt + 1)
            if (gt == -1) { appendText(input.substring(lt)); break }
            val rawTag = input.substring(lt + 1, gt).trim()
            val tagName = rawTag.trimEnd('/').split(Regex("[\\s/>]")).firstOrNull()?.lowercase() ?: ""
            when {
                tagName.startsWith("br") -> append("\n")
                tagName.startsWith("p") || tagName.startsWith("div") ||
                    tagName.startsWith("li") -> append("\n")
                tagName.startsWith("/") -> {
                    val close = tagName.removePrefix("/")
                    val idx = stack.indexOfLast { it == close || (close == "span" && it == "refword") }
                    if (idx >= 0) stack.subList(idx, stack.size).clear()
                }
                tagName in listOf("u", "ins", "strong", "b", "em", "i", "sub", "sup") -> {
                    stack.add(tagName)
                }
                tagName == "span" -> {
                    stack.add(if ("ref-word" in rawTag) "refword" else "span")
                }
                else -> { /* ignore unknown tags */ }
            }
            i = gt + 1
        }
        if (length == 0) append(decodeEntities(input))
    }
}

private fun decodeEntities(s: String): String = s
    .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
    .replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'")
    .replace("&nbsp;", " ")
    .replace(Regex("&#(\\d+);")) { it.groupValues[1].toIntOrNull()?.toChar()?.toString() ?: "" }
    .replace(Regex("&#x([0-9a-fA-F]+);")) { it.groupValues[1].toIntOrNull(16)?.toChar()?.toString() ?: "" }
