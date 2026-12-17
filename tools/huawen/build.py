#!/usr/bin/env python3
"""Build the 华文 (Higher Chinese) flashcard data.

Reads   huawen/data/hcl4.json    word bank (units -> entries)
        huawen/data/skills.json  comprehension / oral / writing guides
        huawen/data/notes.json   notes imported from OneNote (optional, see import_notes.py)
Writes  huawen/data/data.js      the same data as a script, so the player also works from file://
        huawen/anki/HCL-Sec4.apkg  Anki deck (one subdeck per unit, plus a skills subdeck)
        huawen/anki/HCL-Sec4.csv   plain CSV for Quizlet, Excel or Anki's text import

Missing pinyin is filled in with pypinyin and written back to hcl4.json, so you can correct it by hand.

    pip install genanki pypinyin
    python3 tools/huawen/build.py
"""
import csv, hashlib, html, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DATA = os.path.join(ROOT, 'huawen', 'data')
ANKI = os.path.join(ROOT, 'huawen', 'anki')
FIELDS = ['word', 'pinyin', 'type', 'english', 'meaningEn', 'meaningZh', 'example', 'exampleEn']


def load(name, default=None):
    p = os.path.join(DATA, name)
    if not os.path.exists(p):
        return default
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def fill_pinyin(bank):
    try:
        from pypinyin import pinyin, Style
    except ImportError:
        print('pypinyin not installed: skipping pinyin fill (pip install pypinyin)')
        return 0
    n = 0
    for u in bank['units']:
        for e in u['entries']:
            if not e.get('pinyin'):
                syl = pinyin(e['word'], style=Style.TONE, heteronym=False, errors=lambda s: [[c] for c in s])
                text = ' '.join(s[0] for s in syl)
                text = re.sub(r'\s*[，、；：]\s*', ', ', text)  # Western punctuation in pinyin
                text = re.sub(r'\s*[。！？]\s*$', '', text)
                text = re.sub(r'\s*[。！？]\s*', '. ', text)
                text = re.sub(r'\s*[“”‘’]\s*', ' ', text).strip()
                e['pinyin'] = text
                n += 1
    return n


def stable_id(text):
    return int(hashlib.sha1(text.encode('utf-8')).hexdigest()[:8], 16)


def build_anki(bank, skills):
    try:
        import genanki
    except ImportError:
        print('genanki not installed: skipping the Anki deck (pip install genanki)')
        return
    css = """.card{font-family:"PingFang SC","Noto Sans SC","Microsoft YaHei",Arial,sans-serif;font-size:20px;text-align:center;color:#16203a;background:#f4f6fa}
.hz{font-size:44px;font-weight:700;margin:8px 0}.hz.long{font-size:26px;line-height:1.6}.py{color:#2350c8;font-size:20px}.en{font-size:22px;margin:8px 0}
.tag{display:inline-block;font-size:13px;padding:2px 8px;border-radius:99px;background:#e6ebf7;color:#4b5773}
.box{text-align:left;max-width:640px;margin:14px auto;padding:10px 14px;border-radius:10px;background:#fff;border:1px solid #dce2ec;font-size:17px;line-height:1.6}
.box b{color:#7a849c;font-size:13px;display:block}.nightMode .card,.card.nightMode{background:#0d1320;color:#e4e9f3}.nightMode .box{background:#141c2d;border-color:#27334b}"""
    back_common = """<hr id=answer>
<div class=py>{{Pinyin}}</div><div class=en>{{English}}</div>
<div class=box><b>释义 Meaning (中文)</b>{{MeaningZh}}</div>
<div class=box><b>Meaning (English)</b>{{MeaningEn}}</div>
{{#Collocation}}<div class=box><b>搭配 Collocations</b>{{Collocation}}</div>{{/Collocation}}
<div class=box><b>例句 Example</b>{{Example}}<br><i>{{ExampleEn}}</i></div>
{{#Section}}<div class=tag>{{Section}}</div>{{/Section}}"""
    model = genanki.Model(
        1607392321, 'Scibook 华文 HCL v2',
        fields=[{'name': n} for n in ['Hanzi', 'Pinyin', 'Type', 'English', 'MeaningEn', 'MeaningZh', 'Example', 'ExampleEn', 'Unit', 'Size', 'Collocation', 'Section']],
        templates=[
            {'name': 'Chinese → English',
             'qfmt': '<span class=tag>{{Unit}} · {{Type}}</span><div class="hz {{Size}}">{{Hanzi}}</div>',
             'afmt': '{{FrontSide}}' + back_common},
            {'name': 'English → Chinese',
             'qfmt': '<span class=tag>{{Unit}} · {{Type}}</span><div class=en>{{English}}</div><div class=box><b>Meaning</b>{{MeaningEn}}</div>',
             'afmt': '<span class=tag>{{Unit}} · {{Type}}</span><div class="hz {{Size}}">{{Hanzi}}</div>' + back_common},
        ],
        css=css)
    skill_model = genanki.Model(
        1607392320, 'Scibook 华文 skills',
        fields=[{'name': 'Front'}, {'name': 'Back'}, {'name': 'Section'}],
        templates=[{'name': 'Card', 'qfmt': '<span class=tag>{{Section}}</span><div class=box style="font-size:20px">{{Front}}</div>',
                    'afmt': '{{FrontSide}}<hr id=answer><div class=box>{{Back}}</div>'}],
        css=css)
    decks = []
    esc = html.escape
    for u in bank['units']:
        deck = genanki.Deck(stable_id('hcl4-' + u['id']), '高级华文 HCL::' + (u.get('group') + '::' if u.get('group') else '') + u['title'])
        for e in u['entries']:
            f = [esc(e.get('word', '')), esc(e.get('pinyin', '')), esc(e.get('type', '')), esc(e.get('english', '')),
                 esc(e.get('meaningEn', '')), esc(e.get('meaningZh', '')), esc(e.get('example', '')), esc(e.get('exampleEn', '')), esc(u['title']), 'long' if len(e.get('word', '')) > 8 else '', esc(e.get('collocation', '')), esc(e.get('section', ''))]
            deck.add_note(genanki.Note(model=model, fields=f, guid=genanki.guid_for('hcl4', u['id'], e['word'], e.get('section', '')), tags=['HCL', u['id'], e.get('type', '') or 'entry']))
        decks.append(deck)
    sk = genanki.Deck(stable_id('hcl4-skills'), '高级华文 HCL::技能 Skills')
    for s in skills['skills']:
        for part in s['sections']:
            for row in part.get('table', []):
                sk.add_note(genanki.Note(model=skill_model, fields=[esc(row[0]) + '<br><small>' + esc(row[1]) + '</small>', esc(row[2]), esc(s['title'] + ' · ' + part['title'])],
                                         guid=genanki.guid_for('hcl4-skill', s['id'], row[0])))
        for i, item in enumerate(s.get('practice', [])):
            opts = '<br>'.join('ABCD'[j] + '. ' + esc(o) for j, o in enumerate(item['options']))
            back = '<b>' + 'ABCD'[item['answer']] + '. ' + esc(item['options'][item['answer']]) + '</b><br>' + esc(item['why'])
            sk.add_note(genanki.Note(model=skill_model, fields=[esc(item['q']) + '<br><br>' + opts, back, esc(s['title'] + ' · 练习')],
                                     guid=genanki.guid_for('hcl4-practice', s['id'], item['q'])))
    decks.append(sk)
    out = os.path.join(ANKI, 'HCL-Sec4.apkg')
    genanki.Package(decks).write_to_file(out)
    print('wrote', os.path.relpath(out, ROOT), sum(len(d.notes) for d in decks), 'notes')


def main():
    bank = load('hcl4.json')
    skills = load('skills.json')
    notes = load('notes.json', {'skills': {}})
    filled = fill_pinyin(bank)
    if filled:
        with open(os.path.join(DATA, 'hcl4.json'), 'w', encoding='utf-8') as f:
            json.dump(bank, f, ensure_ascii=False, indent=1)
        print('filled pinyin for', filled, 'entries')
    os.makedirs(ANKI, exist_ok=True)
    with open(os.path.join(DATA, 'data.js'), 'w', encoding='utf-8') as f:
        f.write('/* Generated by tools/huawen/build.py from hcl4.json, skills.json and notes.json. Edit those, then rebuild. */\n')
        f.write('window.HW_DATA = ' + json.dumps({'bank': bank, 'skills': skills['skills'], 'notes': notes}, ensure_ascii=False) + ';\n')
    print('wrote huawen/data/data.js')
    with open(os.path.join(ANKI, 'HCL-Sec4.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['group', 'unit'] + FIELDS + ['collocation', 'section'])
        for u in bank['units']:
            for e in u['entries']:
                w.writerow([u.get('group', ''), u['title']] + [e.get(k, '') for k in FIELDS] + [e.get('collocation', ''), e.get('section', '')])
    print('wrote huawen/anki/HCL-Sec4.csv')
    build_anki(bank, skills)


if __name__ == '__main__':
    sys.exit(main())
