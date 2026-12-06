#!/usr/bin/env python3
"""Marks the Phase 7 slice E (per-branch stock, item kinds, maximum levels)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's11-1': 'Stock item kind: raw material, ingredient, finished product, packaging, beverage or supply, chosen when the item is created and shown on its row.',
    's11-2': 'Ingredients are stock items of kind ingredient, with unit, quantity, alert level, maximum level and cost.',
    's11-3': 'Finished products are a stock kind, for goods the kitchen produces rather than buys.',
    's11-4': 'Packaging materials are a stock kind.',
    's11-5': 'Beverages are a stock kind, tracked with their own unit and cost.',
    's11-6': 'Supplies are a stock kind.',
    's11-13': 'Maximum level per ingredient; the stock row flags فوق الحد الأقصى when the quantity passes it.',
    's11-10': 'Transfers between branches move stock between branch balances: branch_stock holds what each branch has, ingredients.qty stays the org total, and sending, receiving and cancelling each move the source or destination branch and the batch layers. The stock screen shows each branch value.',
}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[[ x]\] `(s\d+-\d+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')
changed = 0
for i, line in enumerate(lines):
    m = row.match(line)
    if m and m.group(1) in DONE:
        lines[i] = f'- [x] `{m.group(1)}` {m.group(2)} — ✅ done and working — {DONE[m.group(1)]}'
        changed += 1
text = '\n'.join(lines)

counts = {}
current = None
for line in text.split('\n'):
    h = re.match(r'^## Phase (\d+) — ', line)
    if h:
        current = h.group(1)
        counts.setdefault(current, {'done': 0, 'partial': 0, 'in-progress': 0, 'deferred': 0, 'not-started': 0})
        continue
    if current is None:
        continue
    if '— ✅' in line: counts[current]['done'] += 1
    elif '— 🟡' in line: counts[current]['partial'] += 1
    elif '— 🔧' in line: counts[current]['in-progress'] += 1
    elif '— ⏸' in line: counts[current]['deferred'] += 1
    elif '— ⬜' in line: counts[current]['not-started'] += 1

totals = {k: sum(c[k] for c in counts.values()) for k in ('done', 'partial', 'in-progress', 'deferred', 'not-started')}
allitems = sum(totals.values())
for key, label in (('done', '✅ done and working'), ('partial', '🟡 partially working'), ('in-progress', '🔧 in progress'), ('deferred', '⏸ deferred'), ('not-started', '⬜ not started')):
    text = re.sub(r'\| ' + label + r' \| \d+ \|', f'| {label} | {totals[key]} |', text)
text = re.sub(r'\| \*\*all\*\* \| \*\*\d+\*\* \|', f'| **all** | **{allitems}** |', text)

def fix_phase_row(m):
    num = m.group(1)
    c = counts.get(num)
    if not c:
        return m.group(0)
    return f'| {num} | {m.group(2)} | {sum(c.values())} | {c["done"]} | {c["partial"] + c["in-progress"]} | {c["not-started"]} |'

text = re.sub(r'^\| (\d+) \| (.+?) \| \d+ \| \d+ \| \d+ \| \d+ \|$', fix_phase_row, text, flags=re.M)
PHASES.write_text(text, encoding='utf-8')

status = json.loads(STATUS.read_text(encoding='utf-8'))
for k, note in DONE.items():
    status[k] = {'status': 'done', 'note': note, 'phase': 7}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase7', counts.get('7'))
