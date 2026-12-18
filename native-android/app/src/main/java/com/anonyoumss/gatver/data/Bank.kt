package com.anonyoumss.gatver.data

import android.content.Context
import kotlinx.serialization.json.Json

object Bank {
    lateinit var bank: GatBank
        private set
    var motivation: List<Quote> = emptyList()
        private set
    val modules: List<GatModule> get() = bank.modules
    val allQuestions: List<Question> by lazy {
        modules.flatMap { it.questions }
    }
    val questionsById: Map<String, Question> by lazy {
        allQuestions.associateBy { it.id }
    }
    val allPassagesById: Map<String, Passage> by lazy {
        modules.flatMap { it.passages }.associateBy { it.id }
    }

    val TYPE_LABELS = mapOf(
        QuestionType.analogy to "Verbal Analogies",
        QuestionType.sentence_completion to "Sentence Completion",
        QuestionType.contextual_error to "Contextual Error",
        QuestionType.reading to "Reading Comprehension",
    )

    fun typeLabel(t: QuestionType): String = TYPE_LABELS[t] ?: t.name

    fun init(context: Context) {
        if (!::bank.isInitialized) {
            context.assets.open("gatBank.json").use { init(it.bufferedReader()) }
        }
        if (motivation.isEmpty()) {
            val mjson = context.assets.open("motivation.json").bufferedReader().use { it.readText() }
            motivation = Json { ignoreUnknownKeys = true }.decodeFromString(
                kotlinx.serialization.builtins.ListSerializer(Quote.serializer()), mjson)
        }
    }

    fun init(reader: java.io.Reader) {
        if (::bank.isInitialized) return
        val json = reader.use { it.readText() }
        bank = Json { ignoreUnknownKeys = true }.decodeFromString(GatBank.serializer(), json)
    }

    fun moduleById(id: String): GatModule? = modules.firstOrNull { it.id == id }
}
