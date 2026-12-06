#!/usr/bin/env python3
"""Marks the Phase 7 slice D (transfers, FIFO valuation, audit trail)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's11-17': 'FIFO valuation: every batch keeps what is left of it, a sale draws the layer expiring soonest first, cancelling an order returns it to the newest layer, and GET /api/stock/valuation lists the layers with their value (shown on the stock screen). Only goods received through purchasing carry a layer; older stock has none.',
    's11-20': 'Inventory audit: the movement log with reason and date filters, plus in/out totals for the window (GET /api/stock/movements?reason=&days=).',
}

PARTIAL = {
    's11-10': 'Transfers between branches work as a two-step document: sending deducts and writes a transfer_out movement, receiving adds it back and writes transfer_in, cancelling reverses it. Stock is still one pool, so a branch does not hold its own balance yet.',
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
text = text.replace(
    'Section status: 🟡 partially working — Stock items, quantities, adjustments, counts, movements, low-stock alerts, receiving, waste and recipes with costs work; FIFO valuation and automatic consumption are not built',
    'Section status: 🟡 partially working — Stock items, quantities, adjustments, counts, movement audit, low-stock alerts, receiving, waste, recipes with costs, FIFO layers and branch transfers work; per-branch balances and maximum levels are not built')
PHASES.write_text(text, encoding='utf-8')

status = json.loads(STATUS.read_text(encoding='utf-8'))
for k, note in DONE.items():
    status[k] = {'status': 'done', 'note': note, 'phase': 7}
for k, note in PARTIAL.items():
    status[k] = {'status': 'partial', 'note': note, 'phase': 7}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase7', counts.get('7'))
