#!/usr/bin/env python3
"""Import words and notes from OneNote (or any list) into the 华文 HCL module.

OneNote: open the page or section, then File > Export (desktop: Word .docx or PDF; web: Print > Save as PDF),
or select all, copy, and paste into a .txt file. Then:

  Words into a unit (creates the unit if it is new):
    python3 tools/huawen/import_notes.py --unit u1 vocab.docx
    python3 tools/huawen/import_notes.py --unit "单元三 社会关怀" words.txt
  Notes into a skills tab:
    python3 tools/huawen/import_notes.py --skill oral 口试技巧.pdf
    python3 tools/huawen/import_notes.py --skill writing --title "议论文结构" notes.docx
  The JSON downloaded from the Import tab of the web app (your pasted words and notes):
    python3 tools/huawen/import_notes.py huawen-my-notes.json
  Replace a unit's title with your textbook's real one:
    python3 tools/huawen/import_notes.py --unit s4u2 --rename "中四 单元二 ……"

Then rebuild: python3 tools/huawen/build.py  (fills in missing pinyin and regenerates the Anki deck)

Word lines: one entry per line, fields split by tab, | , ｜ or " - " (or "词语：释义").
Pinyin, English and Chinese fields are recognised automatically; a line like "单元三" starts a new unit.
"""
import argparse, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DATA = os.path.join(ROOT, 'huawen', 'data')
HAN = re.compile(r'[\u3400-\u9fff]')
TONED = re.compile(r'[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]')
PINYIN = re.compile(r"^[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ\s'’·,，.0-9]+$")
SKILLS = ('comprehension', 'oral', 'writing')


def read_text(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == '.docx':
        import docx  # python-docx
        d = docx.Document(path)
        lines = [p.text for p in d.paragraphs]
        for t in d.tables:
            for r in t.rows:
                lines.append(' | '.join(c.text.strip() for c in r.cells))
        return '\n'.join(lines)
    if ext == '.pdf':
        import pdfplumber
        with pdfplumber.open(path) as pdf:
            return '\n'.join((p.extract_text() or '') for p in pdf.pages)
    if ext in ('.html', '.htm', '.mht', '.mhtml'):
        raw = open(path, encoding='utf-8', errors='ignore').read()
        raw = re.sub(r'(?is)<(script|style).*?</\1>', '', raw)
        raw = re.sub(r'(?i)<br\s*/?>|</(p|div|li|tr|h\d)>', '\n', raw)
        raw = re.sub(r'(?i)</t[dh]>', ' | ', raw)
        import html
        return html.unescape(re.sub(r'<[^>]+>', '', raw))
    return open(path, encoding='utf-8-sig', errors='ignore').read()


def parse_vocab(text):
    units, cur = [], None
    for raw in text.splitlines():
        line = re.sub(r'^\s*(?:[-*•·▪◦]|\d+[.)、]|[（(]\d+[)）])\s*', '', raw).strip()
        if not line:
            continue
        if re.match(r'^(单元|unit\s*\d|第[一二三四五六七八九十\d]+课)', line, re.I) and len(line) < 30 and not re.search(r'[|｜\t]', line):
            cur = {'title': line.rstrip(':：'), 'entries': []}
            units.append(cur)
            continue
        parts = [p.strip() for p in re.split(r'\t|\s*[|｜]\s*|\s+[-–—]\s+', line) if p.strip()]
        if len(parts) == 1:
            m = re.match(r'^([^:：]{1,12})[:：](.+)$', line)
            if m:
                parts = [m.group(1).strip(), m.group(2).strip()]
            else:
                # "勤奋 qínfèn diligent": a short word, then pinyin syllables, then English, separated by spaces
                m = re.match(r'^([\u3400-\u9fff]{1,8})\s+(.+)$', line)
                if m:
                    toks, py = m.group(2).split(), []
                    while toks and PINYIN.match(toks[0]) and TONED.search(toks[0]):
                        py.append(toks.pop(0))
                    parts = [p for p in [m.group(1), ' '.join(py), ' '.join(toks)] if p]
        word = parts[0]
        if not HAN.search(word):
            continue
        e = {'word': word, 'pinyin': '', 'type': '', 'english': '', 'meaningEn': '', 'meaningZh': '', 'example': '', 'exampleEn': ''}
        for p in parts[1:]:
            if not e['pinyin'] and PINYIN.match(p) and (TONED.search(p) or re.search(r'\d', p)):
                e['pinyin'] = p
            elif not HAN.search(p):
                k = 'english' if not e['english'] else 'meaningEn' if not e['meaningEn'] else 'exampleEn'
                e[k] = p
            elif word[:2] in p and re.search(r'[，。！？]', p) and not e['example']:
                e['example'] = p
            elif not e['meaningZh']:
                e['meaningZh'] = p
            elif not e['example']:
                e['example'] = p
        e['type'] = '好句' if len(word) > 8 or re.search(r'[，。！？]', word) else '成语' if len(word) == 4 else '词语'
        if cur is None:
            cur = {'title': None, 'entries': []}
            units.append(cur)
        cur['entries'].append(e)
    return [u for u in units if u['entries']]


def find_unit(bank, ref):
    for u in bank['units']:
        if ref and (u['id'] == ref or u['title'] == ref):
            return u
    return None


def merge_entries(unit, entries, bank):
    # A word already in any unit is updated in place (missing fields filled), not added twice.
    by_word = {e['word']: e for u in bank['units'] for e in u['entries']}
    added = updated = 0
    for e in entries:
        old = by_word.get(e['word'])
        if old:
            for k, v in e.items():
                if v and not old.get(k):
                    old[k] = v
                    updated += 1
        else:
            unit['entries'].append(e)
            by_word[e['word']] = e
            added += 1
    return added, updated


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('files', nargs='*')
    ap.add_argument('--unit', help='unit id (s4u1..s4u5, s3u1, ai, ...) or title to add words to; a new title creates a unit')
    ap.add_argument('--rename', help='new title for --unit')
    ap.add_argument('--skill', choices=SKILLS, help='import the files as notes for this skills tab')
    ap.add_argument('--title', help='title for an imported note (default: file name)')
    a = ap.parse_args()

    bank_p, notes_p = os.path.join(DATA, 'hcl4.json'), os.path.join(DATA, 'notes.json')
    bank = json.load(open(bank_p, encoding='utf-8'))
    notes = json.load(open(notes_p, encoding='utf-8')) if os.path.exists(notes_p) else {'skills': {}}

    if a.rename:
        u = find_unit(bank, a.unit)
        if not u:
            sys.exit('unknown unit: %s' % a.unit)
        u['title'] = a.rename
        print('renamed', u['id'], '->', a.rename)

    for path in a.files:
        if path.lower().endswith('.json'):
            j = json.load(open(path, encoding='utf-8'))
            for cu in j.get('units', []):
                u = find_unit(bank, cu.get('title')) or _new_unit(bank, cu.get('title') or 'My words')
                print(cu.get('title'), '-> %d added, %d fields filled' % merge_entries(u, cu.get('entries', []), bank))
            for sid, lst in (j.get('notes') or {}).items():
                for n in lst:
                    notes['skills'].setdefault(sid, []).append({'title': n.get('title', 'Notes'), 'text': n.get('text', ''), 'source': os.path.basename(path)})
                    print('note ->', sid, n.get('title'))
            continue
        text = read_text(path)
        if a.skill:
            notes['skills'].setdefault(a.skill, []).append({'title': a.title or os.path.splitext(os.path.basename(path))[0], 'text': text.strip(), 'source': os.path.basename(path)})
            print('note ->', a.skill, '(%d chars)' % len(text))
            continue
        for pu in parse_vocab(text):
            ref = a.unit or pu['title']
            u = find_unit(bank, ref) or _new_unit(bank, ref or os.path.splitext(os.path.basename(path))[0])
            print(u['title'], '-> %d added, %d fields filled' % merge_entries(u, pu['entries'], bank))

    bank['units'] = [u for u in bank['units'] if u['entries'] or u.get('source') != 'onenote']
    json.dump(bank, open(bank_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(notes, open(notes_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved. Now run: python3 tools/huawen/build.py')


def _new_unit(bank, title):
    n = 1 + max([int(u['id'][1:]) for u in bank['units'] if re.match(r'^u\d+$', u['id'])] or [0])
    u = {'id': 'u%d' % n, 'title': title, 'titleEn': '', 'group': '我的词语 My words', 'source': 'onenote', 'entries': []}
    bank['units'].append(u)
    print('new unit', u['id'], title)
    return u


if __name__ == '__main__':
    main()
