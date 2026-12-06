#!/usr/bin/env python3
"""Marks the Phase 6 (KDS) items in the ledger after the kitchen display build.

Writes the statuses into docs/ledger-status.json and rewrites the matching rows
in docs/PHASES.md, then recounts the totals and the per-phase table.
The spec source files are gone from this machine, so this edits the generated
ledger in place instead of re-running gen-ledger.py.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

MARK = {
    'done': '✅ done and working',
    'partial': '🟡 partially working',
    'in-progress': '🔧 in progress',
    'deferred': '⏸ deferred',
    'not-started': '⬜ not started',
}

DONE = {
    's9-1': 'Incoming orders stream onto the board from the orders table.',
    's9-3': 'Priority 0-2 per order, cycled from the card, sorted first.',
    's9-4': 'Live mm:ss timer per order from created_at.',
    's9-5': 'Green/amber/red aging plus a late flag against the item prep target.',
    's9-6': 'Six stations with filter tabs.',
    's9-7': 'Board filtered per station, ordered by priority then age.',
    's9-8': 'Per-item status new/preparing/ready with timestamps.',
    's9-9': 'Item notes and order notes shown on the card.',
    's9-11': 'Delayed count in the header strip and a red late state per card.',
    's9-12': 'WebAudio beep on a new order, with a sound on/off toggle.',
    's9-13': 'Item button moves new to preparing.',
    's9-14': 'Item button moves preparing to ready.',
    's9-15': 'Order buttons: preparing, ready, served, each writing order_status_history.',
    's9-16': 'Average and slowest preparation minutes, active orders, ready items per station.',
    's9-17': 'Hot kitchen station mapped from category.',
    's9-18': 'Cold station mapped from category.',
    's9-19': 'Grill station mapped from category.',
    's9-20': 'Bakery station exists; no bakery category yet so it shows empty.',
    's9-21': 'Drinks station mapped from category.',
    's9-22': 'Desserts station mapped from category.',
}

PARTIAL = {
    's9-2': 'The board refreshes by polling every 6 seconds; there is no websocket or SSE channel yet.',
    's9-10': 'Allergen badges render from product_allergens, but her allergen tables are empty and there is no screen to fill them.',
    's21-1': 'In-app toasts on the kitchen board only; no notification centre.',
    's21-2': 'Real-time is polling on the kitchen board, not push.',
    's21-7': 'New-order alert exists on the kitchen board (beep and toast); no email, SMS or push.',
    's21-9': 'Order-ready state is written and shown on the customer tracking page; no outbound notification.',
    's28-1': 'New orders appear within the 6 second poll.',
    's28-2': 'Order status changes are stored and polled; no push channel.',
    's28-3': 'Kitchen updates are polled, not pushed.',
}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[ \] `(s\d+-\d+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')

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

# Recount per phase and overall, then rewrite the two tables at the top.
phase_rows = re.findall(r'^## Phase (\d+) — .*$', text, re.M)
counts = {p: {'done': 0, 'partial': 0, 'in-progress': 0, 'deferred': 0, 'not-started': 0} for p in phase_rows}
current = None
for line in text.split('\n'):
    h = re.match(r'^## Phase (\d+) — ', line)
    if h:
        current = h.group(1)
        continue
    if current is None:
        continue
    if '— ✅' in line:
        counts[current]['done'] += 1
    elif '— 🟡' in line:
        counts[current]['partial'] += 1
    elif '— 🔧' in line:
        counts[current]['in-progress'] += 1
    elif '— ⏸' in line:
        counts[current]['deferred'] += 1
    elif '— ⬜' in line:
        counts[current]['not-started'] += 1

totals = {k: sum(c[k] for c in counts.values()) for k in next(iter(counts.values()))}
allitems = sum(totals.values())
text = re.sub(r'\| ✅ done and working \| \d+ \|', f'| ✅ done and working | {totals["done"]} |', text)
text = re.sub(r'\| 🟡 partially working \| \d+ \|', f'| 🟡 partially working | {totals["partial"]} |', text)
text = re.sub(r'\| 🔧 in progress \| \d+ \|', f'| 🔧 in progress | {totals["in-progress"]} |', text)
text = re.sub(r'\| ⏸ deferred \| \d+ \|', f'| ⏸ deferred | {totals["deferred"]} |', text)
text = re.sub(r'\| ⬜ not started \| \d+ \|', f'| ⬜ not started | {totals["not-started"]} |', text)
text = re.sub(r'\| \*\*all\*\* \| \*\*\d+\*\* \|', f'| **all** | **{allitems}** |', text)

def fix_phase_row(m):
    num = m.group(1)
    c = counts.get(num)
    if not c:
        return m.group(0)
    total = sum(c.values())
    return f'| {num} | {m.group(2)} | {total} | {c["done"]} | {c["partial"] + c["in-progress"]} | {c["not-started"]} |'

text = re.sub(r'^\| (\d+) \| (.+?) \| \d+ \| \d+ \| \d+ \| \d+ \|$', fix_phase_row, text, flags=re.M)
PHASES.write_text(text, encoding='utf-8')

status = json.loads(STATUS.read_text(encoding='utf-8'))
for k, note in DONE.items():
    status[k] = {'status': 'done', 'note': note, 'phase': 6}
for k, note in PARTIAL.items():
    status[k] = {'status': 'partial', 'note': note, 'phase': status.get(k, {}).get('phase', 6)}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

print('rows rewritten:', changed)
print('totals:', totals, 'all', allitems)
for p in sorted(counts):
    print(p, counts[p])
