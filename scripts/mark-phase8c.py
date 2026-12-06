#!/usr/bin/env python3
"""Closes the shift, leave and holiday slice of phase 8."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's13-17': 'Shifts are rows with a name and a start and end time (GET/POST /api/hr/shifts, PATCH/DELETE /api/hr/shifts/:id). The staff screen lists them with their upcoming assignment count and adds a new one inline; a shift that is still used by a future assignment cannot be deleted.',
    's13-18': 'Weekly schedule on the staff screen: a grid of every active employee against the seven days of the week, Saturday first, with previous and next week buttons. Each cell picks the shift for that day or clears it, and holidays in the week are marked in the header.',
    's13-19': 'Shift assignments are written per employee and day (POST /api/hr/schedule, one row per employee per day, enforced by a unique index), including a bulk endpoint that fills a date range for a list of employees on chosen weekdays. Assignments carry the real start and end timestamps, with an evening shift that ends after midnight rolling to the next day.',
    's13-20': 'Shift swapping: a swap request names the assignment and the covering employee (POST /api/hr/swaps), stays pending while another request is open on the same shift, and a manager approves or rejects it. Approval moves the assignment to the covering employee with status swapped and removes any conflicting assignment that person already had that day.',
    's13-21': 'Leave requests with a kind (annual, sick, unpaid, emergency, maternity, other), a from and to date and the day count, approved or rejected by a manager (GET/POST /api/hr/leaves, POST /api/hr/leaves/:id/decide). Approved leave writes leave days onto the attendance log for the range, so leave shows up in the attendance summary instead of being counted as absence.',
    's13-22': 'Holidays with a name, date and kind (public, religious, company), listed with delete and added from the staff screen (GET/POST /api/hr/holidays, DELETE /api/hr/holidays/:id). Holidays falling in the displayed week are flagged in the schedule header.',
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
    status[k] = {'status': 'done', 'note': note, 'phase': 8}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase8', counts.get('8'))
