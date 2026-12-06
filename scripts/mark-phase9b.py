#!/usr/bin/env python3
"""Phase 9 slice B: daily closing, register reconciliation, refunds, payment tracking."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's14-8': 'Refunds from the finance screen by order code: the amount is capped at what is left of the order, and the entry reverses revenue, service and VAT proportionally, puts the stock value back into inventory and reverses the cost of sales, so the P&L and the balance sheet both stay correct (POST /api/finance/refunds, GET /api/finance/refunds).',
    's14-11': 'Daily closing: for a chosen day the screen shows cash, card and wallet sales, what went in and out of the drawer, and what the till should hold; the manager types the counted amount, the difference is computed and posted to a cash-differences account, and the day is saved as closed with who closed it and when (GET/POST /api/finance/daily-closing).',
    's14-12': 'Cash register reconciliation: the expected drawer is opening float plus the cash account debits minus its credits for that business day, taken from the journal rather than from the order list, and the counted amount is compared against it with the difference on the screen and in the ledger.',
    's14-13': 'Payment tracking: every paid order writes a payment row with its method, amount and status, the payments screen lists them with the refund taken off each one, and the period is totalled by method (GET /api/finance/payments). Orders paid before this was built were backfilled from their own paid amount and method.',
    's14-24': 'Average order value on the sales report (avg_ticket in GET /api/reports/summary), shown on the reports screen.',
    's14-25': 'Sales trend over the last days on the sales report: revenue and order count per day, charted on the reports screen (days in GET /api/reports/summary).',
    's14-26': 'Payment method distribution on the sales report: cash, card and wallet split of the period, on the reports screen and in the finance payments tab (GET /api/reports/summary, GET /api/finance/payments).',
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
    'Section status: 🟡 partially working — the double-entry ledger, expenses, payables, receivables, cash flow, P&L and balance sheet are live; daily closing, register reconciliation, refunds and payment tracking are still to build',
    'Section status: ✅ done and working — the double-entry ledger, expenses, payables, receivables, cash flow, P&L, balance sheet, trial balance, daily closing, register reconciliation, refunds and payment tracking are all live',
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
    status[k] = {'status': 'done', 'note': note, 'phase': 9}
status['s14'] = {'status': 'done', 'note': 'Section 14 complete: ledger, expenses, AP/AR, cash flow, P&L, balance sheet, trial balance, daily closing, register reconciliation, refunds and payment tracking', 'phase': 9}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase9', counts.get('9'))
