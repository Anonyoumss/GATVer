import json
import re
from pathlib import Path
from bs4 import BeautifulSoup, NavigableString, Tag

# Original source: redesigned verbal practice-book HTML (local file, not in repo).
# Pass paths as args or set GAT_HTML / GAT_OUT env vars.
import os, sys
HTML_PATH = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("GAT_HTML", "source.html"))
OUT_PATH = Path(sys.argv[2] if len(sys.argv) > 2 else os.environ.get("GAT_OUT", "src/data/gatBank.json"))

def clean_text(s: str) -> str:
    s = re.sub(r'\[Generated\]', '', s, flags=re.IGNORECASE)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def normalize_cmp(s: str) -> str:
    s = clean_text(s).lower()
    s = re.sub(r'[^a-z0-9\s]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def format_prompt_html(el: Tag, q_type: str) -> str:
    # Clone or serialize inner HTML, stripping [Generated]
    html = ''.join(str(c) for c in el.contents)
    html = re.sub(r'\[Generated\]', '', html, flags=re.IGNORECASE)
    if q_type == 'contextual_error':
        # Convert (word) or <b>word</b> or <strong>word</strong> to <u class="gat-target">word</u>
        html = re.sub(r'\(([^)]+)\)', r'<u class="gat-target">\1</u>', html)
        html = re.sub(r'<(?:b|strong)>(.*?)</(?:b|strong)>', r'<u class="gat-target">\1</u>', html, flags=re.IGNORECASE)
    return html.strip()

def main():
    soup = BeautifulSoup(HTML_PATH.read_text(encoding='utf-8'), 'html.parser')
    
    modules = []
    current_module = None
    current_section_type = 'analogy'
    current_passage = None
    
    # Walk through all relevant elements in document order
    body = soup.body or soup
    
    # We can iterate over all div elements with specific classes
    targets = body.find_all('div', class_=lambda c: c and any(
        k in c for k in ['mod-cover-card', 'section-banner-title', 'passage-full-width', 'q-card', 'review-box']
    ))
    
    all_questions = []
    
    for el in targets:
        classes = el.get('class', [])
        
        if 'mod-cover-card' in classes:
            title_el = el.find(class_='mod-cover-title')
            mod_title = clean_text(title_el.get_text()) if title_el else f"Module {len(modules) + 1}"
            current_module = {
                'id': f"mod-{len(modules) + 1}",
                'number': len(modules) + 1,
                'title': mod_title,
                'passages': [],
                'questions': [],
                'takeaways': []
            }
            modules.append(current_module)
            current_passage = None
            
        elif 'section-banner-title' in classes:
            txt = clean_text(el.get_text())
            low = txt.lower()
            if 'analogy' in low:
                current_section_type = 'analogy'
                current_passage = None
            elif 'fill in the blanks' in low or 'contextual error' in low:
                current_section_type = 'mixed_fitb_ce'
                current_passage = None
            elif 'passage' in low:
                current_section_type = 'reading'
                
        elif 'passage-full-width' in classes:
            if not current_module:
                continue
            p_title_el = el.find(class_='passage-full-title')
            p_body_el = el.find(class_='passage-full-body')
            p_title = clean_text(p_title_el.get_text()) if p_title_el else "Reading Passage"
            p_html = ''.join(str(c) for c in p_body_el.contents).strip() if p_body_el else ''
            p_html = re.sub(r'\[Generated\]', '', p_html, flags=re.IGNORECASE)
            current_passage = {
                'id': f"{current_module['id']}-p-{len(current_module['passages']) + 1}",
                'title': p_title,
                'bodyHtml': p_html
            }
            current_module['passages'].append(current_passage)
            
        elif 'q-card' in classes:
            if not current_module:
                continue
            zz = el.find(class_='zzmark')
            q_num_el = el.find(class_='q-badge')
            prompt_el = el.find(class_='q-prompt')
            choice_els = el.find_all('div', class_='choice-item')
            
            prompt_text = clean_text(prompt_el.get_text()) if prompt_el else ''
            
            # Determine exact type
            q_type = current_section_type
            if q_type == 'mixed_fitb_ce':
                if '___' in prompt_text or '…' in prompt_text or '...' in prompt_text:
                    q_type = 'sentence_completion'
                else:
                    q_type = 'contextual_error'
            
            choices = []
            for ch in choice_els:
                lbl_el = ch.find(class_='choice-label')
                txt_el = ch.find(class_='choice-text')
                lbl = clean_text(lbl_el.get_text()) if lbl_el else ''
                txt = clean_text(txt_el.get_text()) if txt_el else ''
                choices.append({'label': lbl, 'text': txt})
            
            q_obj = {
                'id': clean_text(zz.get_text()) if zz else f"Q{len(all_questions)+1}",
                'number': int(clean_text(q_num_el.get_text())) if q_num_el and clean_text(q_num_el.get_text()).isdigit() else len(all_questions) + 1,
                'moduleId': current_module['id'],
                'moduleNumber': current_module['number'],
                'moduleTitle': current_module['title'],
                'type': q_type,
                'passageId': current_passage['id'] if (q_type == 'reading' and current_passage) else None,
                'promptText': prompt_text,
                'promptHtml': format_prompt_html(prompt_el, q_type) if prompt_el else '',
                'choices': choices,
                'correctLabel': None,
                'answerSource': None
            }
            current_module['questions'].append(q_obj)
            all_questions.append(q_obj)
            
        elif 'review-box' in classes:
            if not current_module:
                continue
            title_el = el.find(class_='review-title')
            r_title = clean_text(title_el.get_text()) if title_el else ''
            r_text = clean_text(el.get_text(' | '))
            current_module['takeaways'].append({'title': r_title, 'text': r_text})
            
            # Try to extract → answer pairs
            # In review-box, items often have "prompt → answer"
            for li in el.find_all(['li', 'div', 'p']):
                t = clean_text(li.get_text(' '))
                if '→' in t:
                    parts = t.split('→', 1)
                    cue = normalize_cmp(parts[0])
                    ans = normalize_cmp(parts[1])
                    if not ans:
                        continue
                    # Match against questions in current_module without correctLabel
                    for q in current_module['questions']:
                        if q['correctLabel']:
                            continue
                        qp = normalize_cmp(q['promptText'])
                        if cue and (cue[:20] in qp or qp[:20] in cue):
                            for ch in q['choices']:
                                if normalize_cmp(ch['text']) == ans or ans in normalize_cmp(ch['text']):
                                    q['correctLabel'] = ch['label']
                                    q['answerSource'] = 'review-box'
                                    break

    matched = sum(1 for q in all_questions if q['correctLabel'])
    print(f"Modules: {len(modules)}, Total questions: {len(all_questions)}, Matched from review-box: {matched}, Unmatched: {len(all_questions) - matched}")
    
    # Breakdown by type
    from collections import Counter
    print("By type:", Counter(q['type'] for q in all_questions))
    print("Unmatched by type:", Counter(q['type'] for q in all_questions if not q['correctLabel']))
    
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps({'modules': modules}, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f"Wrote {OUT_PATH}")

if __name__ == '__main__':
    main()
