#!/usr/bin/env python3
"""Phase 9 slice A: the double-entry accounting spine under section 14."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's14-1': 'Every paid order posts a balanced journal entry: cash or bank debited with the total, sales, service and VAT credited, the discount debited to a contra-revenue account, and cost of goods sold debited against inventory from the recipe cost (postSale in api.mjs, runs automatically on payment and again on POST /api/finance/post-all).',
    's14-2': 'Expenses recorded from the finance screen with category, amount, note, date and cash or bank payment; saving one writes the expense row, posts a balanced entry against the category account and stamps the entry on the row (GET/POST /api/finance/expenses).',
    's14-3': 'Operating costs live on the chart of accounts: rent, utilities, supplies, maintenance, marketing and salaries each have their own expense account, and the P&L reports them by account (GET /api/finance/pnl).',
    's14-4': 'A received purchase order posts inventory debited and the supplier credited for the order total, once per order (postPurchaseOrder).',
    's14-5': 'A paid payroll run posts salaries and wages debited, cash credited with the net and the deductions credited to a payable account (postPayrollRun).',
    's14-6': 'VAT charged on orders is credited to a tax payable account at the moment of sale, and appears as a liability on the balance sheet (account 2100).',
    's14-7': 'Order discounts are debited to a contra-revenue account, so the P&L shows gross sales and the discounts given against them (account 4900).',
    's14-9': 'Cash flow on the finance screen: money in and out of the cash and bank accounts by day and by source — sales, supplier payments, expenses — with the period totals and the net (GET /api/finance/cash-flow).',
    's14-10': 'Profit and loss for any date range, on the finance screen: revenue by account, cost of goods sold, operating expenses, gross profit, net profit and margin (GET /api/finance/pnl).',
    's14-14': 'Accounts payable: every supplier invoice that is not fully paid, with the supplier, the amount already paid and what is still owed, totalled (GET /api/finance/payable).',
    's14-15': 'Accounts receivable: every order that is not yet paid, with the customer, the phone and the amount owed, totalled (GET /api/finance/receivable).',
    's14-16': 'Journal entries: a numbered double-entry ledger with the date, memo, source and both sides of each entry, readable on the finance screen and idempotent per source document so re-posting never duplicates a sale, purchase, payment, payroll run or expense (GET /api/finance/journal).',
    's14-17': 'Expense categories seeded with their accounts (rent 6200, utilities 6300, supplies 6400, maintenance 6500, marketing 6600, salaries 6100, other 6700); a new category is added from the API and every category shows how many expenses use it (GET/POST /api/finance/expense-categories).',
    's14-18': 'Financial reports on one screen: trial balance that proves debits equal credits, profit and loss, balance sheet with a balance check, and cash flow, each for a chosen date range (GET /api/finance/trial-balance, /pnl, /balance-sheet, /cash-flow).',
    's14-19': 'Total revenue for the period, split across the sales, service and discount accounts, on the P&L and the finance overview.',
    's14-20': 'Total expenses for the period, split between cost of goods sold and operating expenses by account, on the P&L and the finance overview.',
    's14-21': 'Gross profit — revenue minus cost of goods sold — on the P&L and the finance overview card.',
    's14-22': 'Net profit — gross profit minus operating expenses — on the P&L and the finance overview card.',
    's14-23': 'Profit margin as a percentage of revenue, on the P&L header and the overview card.',
    's19-25': 'Profit and loss report for any date range, wired to the journal rather than to order totals, shown on the finance screen (GET /api/finance/pnl).',
    's19-26': 'Expenses report: every expense in the period with its category, account, note, payment method and amount, plus the period total (GET /api/finance/expenses).',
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

# section status lines
text = text.replace(
    '### §14 FINANCE & ACCOUNTING\n',
    '### §14 FINANCE & ACCOUNTING\n\nSection status: 🟡 partially working — the double-entry ledger, expenses, payables, receivables, cash flow, P&L and balance sheet are live; daily closing, register reconciliation, refunds and payment tracking are still to build\n',
    1)
text = text.replace(
    'Section status: 🟡 partially working — Today\'s totals, payment mix, 14-day trend, best sellers and hourly sales work; exports and P&L are not built',
    'Section status: 🟡 partially working — Today\'s totals, payment mix, 14-day trend, best sellers, hourly sales, P&L and expenses work; exports and the rest of the intelligence reports are still to build',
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
status['s14'] = {'status': 'partial', 'note': 'Double-entry ledger, expenses, AP/AR, cash flow, P&L, balance sheet and trial balance are live; daily closing, register reconciliation, refunds and payment tracking remain', 'phase': 9}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase9', counts.get('9'))
