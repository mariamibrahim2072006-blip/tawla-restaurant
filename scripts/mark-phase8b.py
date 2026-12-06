#!/usr/bin/env python3
"""Closes the attendance-depth slice of phase 8: breaks, lateness, absence, overtime."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's13-12': 'Breaks on the attendance row: بدء الاستراحة and إنهاء الاستراحة buttons on the open shift (POST /api/hr/attendance/:id/break). Each break is a row in attendance_breaks with start, end and minutes; the total is stored on the attendance row and subtracted from hours worked. An open break closes itself at clock-out.',
    's13-14': 'Lateness measured against the shift the employee is scheduled for that day: at clock-in the server compares the time to employee_shifts.starts_at, subtracts the grace period from hr_settings (10 minutes by default) and stores minutes_late. A late row gets a متأخر chip with its minutes, and the day summary adds up late minutes.',
    's13-15': 'Absence: the attendance screen lists everyone scheduled today with no record, and سجّل غياب writes an absence row (POST /api/hr/attendance/absent) that carries the day but no clock-in. Absences count in the day summary and in the per-employee period summary.',
    's13-16': 'Overtime: at clock-out the server measures the time past the scheduled shift end, subtracts the overtime grace (10 minutes by default), stores overtime_minutes and shows it on the row as +N د إضافي and in the summaries.',
    's13-26': 'Overtime is recorded per attendance row in minutes (overtime_minutes) and totalled per employee over the chosen period in the attendance summary, so it is ready to feed payroll.',
    's13-13': 'Attendance reports: the day log (clock in, out, breaks, lateness, overtime, hours) for any date, plus a per-employee summary over the last 7 or 30 days with days present, late days, late minutes, absent days, overtime and hours worked (GET /api/hr/attendance and /api/hr/attendance/summary?days=).',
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
