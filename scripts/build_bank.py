#!/usr/bin/env python3
"""Build gatBank.json from the verified GATVer_questions.json export.

Usage: python3 scripts/build_bank.py <questions.json> <out_bank.json> [old_bank.json]

The new export is the single source of truth for questions, choices,
answers, passages, flags and memory stories. Question IDs stay stable
(ZZQ### = global question number) so stats/history/mistakes survive.
Module takeaways are preserved from the previous bank when present,
since the export does not carry them.
"""
import json
import re
import html
import sys

TYPE_MAP = {
    "analogy": "analogy",
    "sentence_completion": "sentence_completion",
    "contextual_error": "contextual_error",
    "passage_question": "reading",
}

MARK_RE = re.compile(r"\[\[(.+?)\]\]")


def esc(s: str) -> str:
    return html.escape(s or "", quote=False)


def marked_to_html(marked: str, wrap: str) -> str:
    """Convert [[word]] markers into HTML spans, escaping everything else."""
    out = []
    pos = 0
    for m in MARK_RE.finditer(marked or ""):
        out.append(esc(marked[pos:m.start()]))
        out.append(f'<{wrap} class="err-word">{esc(m.group(1))}</{wrap}>' if wrap == "u"
                   else f'<span class="ref-word">{esc(m.group(1))}</span>')
        pos = m.end()
    out.append(esc((marked or "")[pos:]))
    return "".join(out)


GEN_MARK_RE = re.compile(r"\s*[\(\[]?\s*Generated\s*[\)\]]?\s*$", re.IGNORECASE)


def clean(s: str) -> str:
    """Strip trailing '(Generated)' / '[Generated]' provenance markers."""
    return GEN_MARK_RE.sub("", s or "").strip()


def plain(marked: str) -> str:
    return MARK_RE.sub(r"\1", marked or "")


def build_passage(module_num: int, idx: int, p: dict) -> dict:
    paras = []
    for para in p.get("paragraphs_marked") or p.get("paragraphs") or []:
        body = marked_to_html(para, "span") if "[[" in para else f"<p>{esc(para)}</p>"
        if body.startswith("<p>") is False and "<span" in body:
            # marked_to_html returns inline html; wrap whole paragraph
            paras.append(f"<p>{body}</p>")
        else:
            paras.append(body if body.startswith("<p>") else f"<p>{body}</p>")
    # simpler: rebuild cleanly
    paras = []
    for para in p.get("paragraphs_marked") or p.get("paragraphs") or []:
        inner = ""
        pos = 0
        for m in MARK_RE.finditer(para):
            inner += esc(para[pos:m.start()])
            inner += f'<span class="ref-word">{esc(m.group(1))}</span>'
            pos = m.end()
        inner += esc(para[pos:])
        paras.append(f"<p>{inner}</p>")
    title = re.sub(r"\s*Restored Passage Text\s*$", "", p.get("title", "")).strip()
    return {
        "id": f"mod-{module_num}-p-{idx}",
        "title": title or f"Passage {idx}",
        "bodyHtml": "\n".join(paras),
        "underlinedWords": p.get("underlined_words") or [],
        "generated": bool(p.get("generated_passage")),
        "partlyGenerated": bool(p.get("partly_generated")),
    }


def build_question(module: dict, sec: str, q: dict, passage_id: str | None) -> dict:
    qtype = TYPE_MAP[q["type"]]
    marked = q.get("question_marked") or q.get("question") or ""
    plain_text = clean(plain(q.get("question") or marked))
    if qtype == "contextual_error":
        prompt_html = marked_to_html(marked, "u")
    else:
        prompt_html = esc(plain_text)
    options = q.get("options") or {}
    choices = [
        {"label": lbl, "text": clean(str(options.get(lbl, "")))}
        for lbl in ("A", "B", "C", "D")
    ]
    note = q.get("flag_note") if q.get("flagged") else None
    if q.get("flag_level"):
        note = (f"[Flag level {q['flag_level']}] " + note) if note else f"Flag level {q['flag_level']}"
    question = {
        "id": f"ZZQ{q['number']:03d}",
        "number": q["number"],
        "moduleId": f"mod-{module['module']}",
        "moduleNumber": module["module"],
        "moduleTitle": module["name"],
        "type": qtype,
        "passageId": passage_id,
        "promptText": plain_text,
        "promptHtml": prompt_html,
        "choices": choices,
        "correctLabel": q["answer_letter"],
        "answerSource": "manual_review",
    }
    if note:
        question["note"] = note
    if q.get("flagged"):
        question["flagged"] = True
        question["flagLevel"] = q.get("flag_level", 1)
    if q.get("relationship"):
        question["relationship"] = q["relationship"]
    if q.get("generated_options"):
        question["generatedOptions"] = q["generated_options"]
    return question


def main() -> None:
    src_path, out_path = sys.argv[1], sys.argv[2]
    old_path = sys.argv[3] if len(sys.argv) > 3 else None
    data = json.load(open(src_path))

    old_takeaways = {}
    if old_path:
        old = json.load(open(old_path))
        for m in old["modules"]:
            old_takeaways[m["number"]] = m.get("takeaways", [])

    modules = []
    for m in data["modules"]:
        num = m["module"]
        sections = m["sections"]
        passages = []
        passage_questions = []
        for idx, p in enumerate(sections.get("passages", []), start=1):
            pid = f"mod-{num}-p-{idx}"
            passages.append(build_passage(num, idx, p))
            for q in p.get("questions", []):
                passage_questions.append(build_question(m, "passages", q, pid))

        questions = []
        for sec in ("analogy", "sentence_completion", "contextual_error"):
            for q in sections.get(sec, []):
                questions.append(build_question(m, sec, q, None))
        questions.extend(passage_questions)
        questions.sort(key=lambda q: q["number"])

        modules.append({
            "id": f"mod-{num}",
            "number": num,
            "title": m["name"],
            "nickname": m.get("nickname"),
            "memoryStory": m.get("memory_story"),
            "score": m.get("score"),
            "flaggedCount": m.get("flagged_count", 0),
            "passages": passages,
            "questions": questions,
            "takeaways": old_takeaways.get(num, []),
        })

    bank = {"modules": modules}
    with open(out_path, "w") as f:
        json.dump(bank, f, ensure_ascii=False, indent=1)
        f.write("\n")
    total = sum(len(m["questions"]) for m in modules)
    flagged = sum(1 for m in modules for q in m["questions"] if q.get("flagged"))
    print(f"wrote {out_path}: {len(modules)} modules, {total} questions, {flagged} flagged")


if __name__ == "__main__":
    main()
