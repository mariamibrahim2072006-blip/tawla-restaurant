#!/usr/bin/env python3
"""Marks the Phase 7 slice B (recipe costs, stock counts, expiry, price comparison)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's11-11': 'Stock count sheet per ingredient; posting a count sets the quantity and writes a movement with reason count.',
    's11-16': 'Batches are created on receiving (batch no = PO code, qty, unit cost, expiry) and listed on the stock screen with days left; sales do not draw down a specific batch yet (see FIFO).',
    's11-23': 'Recipe editor on the menu screen: each dish lists its ingredients (recipes table, PUT /api/menu/items/:id/recipe).',
    's11-24': 'Quantity per ingredient line in the recipe, in the ingredient unit.',
    's11-25': 'Recipe cost per dish computed from ingredient cost_per_unit and shown on every menu row (GET /api/menu/recipes).',
    's11-26': 'Cost per serving shown with selling price and margin percent on each menu row.',
    's12-15': 'Price comparison tab compares the last paid unit cost per ingredient across suppliers and flags the cheapest (GET /api/purchases/prices).',
}

PARTIAL = {
    's11-15': 'Expiry is captured on receiving and listed on the stock screen with days left and an expired count; no automatic alert or auto-waste at expiry.',
}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[[ x]\] `(s\d+-\d+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')
changed = 0
for i, line in enumerate(lines):
    m = row.match(line)
    if not m:
        continue
    item, label = m.group(1), m.group(2)
    if item in DONE:
        lines[i] = f'- [x] `{item}` {label} — ✅ done and working — {DONE[item]}'
        changed += 1
    elif item in PARTIAL:
        lines[i] = f'- [ ] `{item}` {label} — 🟡 partially working — {PARTIAL[item]}'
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

# section 11 header status line
text = text.replace(
    'Section status: 🟡 partially working — Stock items, quantities, adjustments, movements and low-stock alerts work; recipes and automatic consumption are not built',
    'Section status: 🟡 partially working — Stock items, quantities, adjustments, counts, movements, low-stock alerts, receiving, waste and recipes with costs work; FIFO valuation and automatic consumption are not built')

PHASES.write_text(text, encoding='utf-8')

status = json.loads(STATUS.read_text(encoding='utf-8'))
for k, note in DONE.items():
    status[k] = {'status': 'done', 'note': note, 'phase': 7}
for k, note in PARTIAL.items():
    status[k] = {'status': 'partial', 'note': note, 'phase': 7}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase7', counts.get('7'))
