#!/usr/bin/env python3
"""Marks the Phase 7 procurement slice (suppliers, purchase orders, receiving, waste)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's11-18': 'Waste log per ingredient with reason, cost and stock deduction (movement reason waste).',
    's11-19': 'Damaged goods are a waste reason; the cost leaves stock and shows in the waste tab.',
    's11-21': 'Receiving a purchase line raises stock, averages the unit cost, writes a movement and a batch.',
    's11-22': 'Receiving reconciles what was ordered against what arrived (partial or received).',
    's12-1': 'Supplier profiles with CRUD from the suppliers screen.',
    's12-2': 'Contact name, phone, email, address and payment terms on each supplier.',
    's12-6': 'Purchase orders with lines, unit costs, total and status sent/partial/received/cancelled.',
    's12-8': 'Goods receiving per line, with partial receipts allowed.',
    's12-10': 'Purchase history list with supplier, items and totals.',
    's12-14': 'Spent total per supplier on the supplier card.',
}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[[ x]\] `(s\d+-\d+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')
changed = 0
for i, line in enumerate(lines):
    m = row.match(line)
    if not m or m.group(1) not in DONE:
        continue
    item, label = m.group(1), m.group(2)
    lines[i] = f'- [x] `{item}` {label} — ✅ done and working — {DONE[item]}'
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
