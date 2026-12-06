#!/usr/bin/env python3
"""Phase 10 slice A: delivery management, section 15."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's15-1': 'Delivery orders: an order can be turned into a delivery with a zone, a fee and an estimated arrival; it reaches the POS and the kitchen board exactly like a dine-in order, and the fee is added to the order total, taxed and posted to the ledger as delivery revenue (POST /api/delivery/orders).',
    's15-2': 'Driver records with name, phone, vehicle and availability, added from the delivery screen (GET/POST /api/delivery/drivers, PATCH /api/delivery/drivers/:id).',
    's15-3': 'Driver assignment: a delivery is assigned to an available driver in one pick, the driver flips to on-delivery, and returns to available when the last open delivery closes (POST /api/delivery/:id/assign).',
    's15-4': 'Delivery zones with a fee, a minimum order and an expected arrival time, seeded with three Cairo zones and editable from the screen (GET/POST /api/delivery/zones, PATCH /api/delivery/zones/:id).',
    's15-5': 'Delivery pricing: the zone fee is charged on the order and posted with the service revenue line, so it appears in revenue, VAT and the P&L rather than being an off-book charge.',
    's15-6': 'Distance-based pricing: a zone can carry a per-kilometre fee, added to the base fee when a distance is supplied with the delivery.',
    's15-7': 'Estimated delivery time: each delivery gets an estimated arrival from its zone ETA, and the performance report measures how many arrived inside it.',
    's15-8': 'Delivery status: pending, assigned, picked up, delivered and failed, moved from the delivery board with a timestamp on each step (POST /api/delivery/:id/status).',
    's15-9': 'Driver availability: offline, available or on delivery, set by the manager or automatically by assignment and completion, and only available drivers can be assigned.',
    's15-10': 'Delivery history: the board keeps the last 40 finished deliveries with driver, status, time and duration, and the performance report covers any date range.',
    's15-12': 'Delivery performance: totals, average minutes from order to delivery, average time on the road, on-time percentage against the estimate, failure percentage and fees, split by driver and by zone (GET /api/delivery/performance).',
    's15-13': 'Failed deliveries: a failure is recorded with its reason, the driver is freed, and the order is cancelled so it stops showing as live.',
    's15-14': 'Proof of delivery: the name of who received the order is stored on the delivery when it is marked delivered.',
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

text = text.replace(
    '### §15 DELIVERY MANAGEMENT\n',
    '### §15 DELIVERY MANAGEMENT\n\nSection status: 🟡 partially working — orders, zones and fees, drivers, assignment, status, history, proof of delivery and performance are live; customer-facing tracking of the delivery step and driver-side screens are still to build\n',
    1)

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
    status[k] = {'status': 'done', 'note': note, 'phase': 10}
status['s15'] = {'status': 'partial', 'note': 'Delivery orders, zones, fees, drivers, assignment, status, history, proof and performance are live; customer tracking of the delivery step and driver screens remain', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
