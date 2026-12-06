#!/usr/bin/env python3
"""Closes the payroll slice of phase 8."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's13-23': 'A payroll run covers a period and calculates every active employee: base pay from the salary and its pay cycle (a monthly salary over 26 working days and 8 hours a day, a daily rate per attended day, an hourly rate per worked hour), overtime pay at the hourly rate from the overtime minutes in the attendance log, absence deducted at the daily rate, then bonuses and deductions. Runs are draft, approved or paid; totals are stored on the run (POST /api/hr/payroll/run, GET /api/hr/payroll/:id).',
    's13-24': 'Bonuses are payroll adjustments with a label and an amount, added to a draft run per employee and folded into gross (POST /api/hr/payroll/:id/adjust).',
    's13-25': 'Deductions are the same adjustments with kind deduction, plus the automatic absence deduction; both are subtracted from gross to give net.',
    's13-26': 'Overtime feeds pay: the run reads overtime minutes per employee from the attendance log and pays them at the hourly rate, shown as أجر إضافي on the item and on the payslip.',
    's13-27': 'Payslip per employee per run: restaurant name, period, employee, position and branch, days present, absent and on leave, hours, base, overtime pay with its minutes, each bonus and deduction with its label, absence deduction and the net (GET /api/hr/payroll/:id/payslip/:employeeId), opened from the run screen.',
    's13-28': 'Payroll report over a date range: every run with its status, employee count, gross, deductions and net, the range totals, and a per-employee total across runs (GET /api/hr/payroll/report). The staff screen shows the range net and run count on the payroll card.',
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
