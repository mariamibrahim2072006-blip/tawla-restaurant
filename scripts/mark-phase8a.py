#!/usr/bin/env python3
"""Closes the first slice of phase 8: employee records, documents, attendance clock."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's13-1': 'An employee record per staff member: name, position, department, branch, hire date, national ID, phone, address, salary and pay cycle, emergency contact, status and notes. Shown in the الموارد البشرية card on the staff screen and edited in a modal (GET/POST /api/hr/employees, PATCH/DELETE /api/hr/employees/:id). One record is created for every existing login so attendance has someone to point at.',
    's13-2': 'Personal data on the record: full name, national ID, phone, address and free notes, all editable in the edit modal and saved through PATCH /api/hr/employees/:id.',
    's13-3': 'Position per employee, stored and shown on the card and in the modal; new hires and edits set it.',
    's13-4': 'Department per employee (hall, kitchen, cashier, ...) with suggestions in the modal, shown on the card.',
    's13-5': 'Every employee belongs to a branch, picked from the branch list in the modal (الفرع الرئيسي or فرع المهندسين) and shown on the card.',
    's13-6': 'Documents per employee: title, kind, reference number, issue date, expiry date and a note, listed in a documents modal with the count on the card (GET/POST /api/hr/employees/:id/documents).',
    's13-7': 'Employment status: active, on leave, suspended or terminated, enforced by a check constraint, shown as a chip on the card and changed from the modal. The status is recorded and displayed; it does not yet block that person from logging in.',
    's13-8': 'Salary and pay cycle (monthly, daily or hourly) per employee, shown on the card as 7,000 ج.م بالشهر and editable in the modal. Payslips and payroll runs come later in this phase.',
    's13-9': 'Emergency contact name and phone per employee, shown on the card as في الطوارئ and editable in the modal.',
    's13-10': 'Clock in from the staff screen stamps the time for that employee and day (POST /api/hr/attendance/clock-in). A second clock-in on the same day is refused with a clear message.',
    's13-11': 'Clock out fills the out time and computes hours worked (POST /api/hr/attendance/clock-out); the day row shows in and out with the hours.',
    's13-13': 'Attendance log for any day, picked with a date field: employee, clock in, clock out and hours worked (GET /api/hr/attendance?date=).',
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
