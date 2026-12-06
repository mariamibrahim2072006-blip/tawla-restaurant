#!/usr/bin/env python3
"""Phase 10 slice B: customer tracking + driver app."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's15-11': 'Customer delivery tracking: the storefront tracking page shows a four-step progress bar (بانتظار سائق، مع السائق، في الطريق، تم التسليم) with the estimated arrival, the driver name, the failure reason when it fails and the delivery time, read from the public tracking endpoint (GET /api/public/orders/:code?phone=).',
    's15-2': 'Driver records with name, phone, vehicle and availability, added from the delivery screen, and each driver can have a staff login with the driver role that opens only their own deliveries (GET/POST /api/delivery/drivers, PATCH /api/delivery/drivers/:id, GET /api/delivery/mine).',
    's15-9': 'Driver availability: offline, available or on delivery, set by the manager or automatically by assignment and completion, and only available drivers can be assigned; a driver signed in on the driver role sees only their assigned deliveries and can move them to picked up, delivered or failed.',
    's15-13': 'Failed deliveries: a failure is recorded with its reason, the driver is freed, and the order is cancelled so it stops showing as live; a failed delivery can be reopened by a manager and sent out again (POST /api/delivery/:id/reopen).',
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

text = re.sub(
    r'Section status: 🟡 partially working — orders, zones and fees[^\n]*\n',
    'Section status: 🟡 partially working — orders, zones and fees, drivers, driver logins, assignment, status, customer tracking, history, proof of delivery, failure and retry, and performance are live; driver earnings are still to build\n',
    text, count=1)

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
status['s15'] = {'status': 'partial', 'note': 'Delivery orders, zones, fees, drivers with logins, assignment, status, customer tracking, history, proof, failure and retry, and performance are live; driver earnings remain', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
