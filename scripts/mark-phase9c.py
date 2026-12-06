#!/usr/bin/env python3
"""Phase 9 slice C: the section 19 reporting and analytics layer."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's19-2': 'Weekly sales: revenue and order count bucketed by week for the chosen range (trend.weeks in GET /api/reports/analytics), on the analytics screen.',
    's19-3': 'Monthly sales: the same figures bucketed by month (trend.months).',
    's19-4': 'Yearly sales: the same figures bucketed by year (trend.years).',
    's19-5': 'Sales by branch: orders and revenue per branch for the range (by_branch), on the analytics screen.',
    's19-6': 'Sales by category: quantity and revenue per menu category, joined through order items to the menu (by_category).',
    's19-7': 'Sales by product: quantity, revenue, cost, profit and margin per item sold in the range (products).',
    's19-10': 'Order completion time: average minutes from order creation to payment for paid orders in the range (operations.avg_completion_minutes).',
    's19-11': 'Average preparation time: average minutes between the preparing and ready moves in the order status history, with the number of orders it was measured on shown next to it so a thin sample is not read as a fact (operations.avg_prep_minutes, prep_measured).',
    's19-12': 'Cancellation rate: cancelled orders over paid plus cancelled orders in the range, as a percentage (cancellation).',
    's19-14': 'Table turnover: paid dine-in orders per table per active day, with the orders, revenue and average seated minutes for every table (tables).',
    's19-17': 'Worst sellers: the items with the fewest units sold in the range, next to their revenue and margin (worst), plus every active item that sold nothing at all (unsold).',
    's19-18': 'Most profitable products: items ranked by profit, revenue minus recipe cost (best_margin).',
    's19-19': 'Food cost percentage: cost of goods sold from the journal against net sales (subtotal minus discounts, so VAT is not counted as sales) — 35.14% on the current data (totals.food_cost_pct).',
    's19-20': 'Product profitability: per item revenue, recipe cost, profit and margin percentage (products).',
    's19-21': 'Attendance report for the range: days present, days absent, late minutes and hours worked per employee (attendance).',
    's19-22': 'Productivity in the report: orders handled and revenue per employee for the range, alongside attendance, so hours and output sit on one screen (staff, attendance).',
    's19-23': 'Sales per employee: orders, revenue and average ticket per staff member for the range (staff).',
    's19-24': 'Shift performance: assignments and completed shifts per shift definition in the range (shifts).',
    's19-27': 'Cash flow report: money in and out of the cash and bank accounts by day and source (GET /api/finance/cash-flow).',
    's19-28': 'Inventory valuation: current stock value at cost, shown on the sales report and used as the basis of the opening-balance entry (stock.value in GET /api/reports/summary).',
    's19-31': 'Custom date ranges: from and to date pickers on the analytics screen with 7, 30 and 90 day presets, driving every figure on it (from/to on GET /api/reports/analytics).',
    's19-34': 'CSV export of the period: daily sales, products, payments, staff and expenses, downloaded from the analytics screen with the right Arabic headers and a BOM so Excel opens them correctly (GET /api/reports/export?type=).',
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
    "Section status: 🟡 partially working — Today's totals, payment mix, 14-day trend, best sellers, hourly sales, P&L and expenses work; exports and the rest of the intelligence reports are still to build",
    "Section status: 🟡 partially working — daily/weekly/monthly/yearly sales, branch/category/product splits, profitability, food cost, operations times, table turnover, staff and shift performance, P&L, expenses, cash flow and CSV export all work; delivery performance and reservation conversion wait on those modules, and Excel/PDF/print are not built",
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
status['s19'] = {'status': 'partial', 'note': 'Sales in every time bucket and split, profitability, food cost, operations times, table turnover, staff and shift performance, P&L, expenses, cash flow and CSV export work; delivery performance and reservation conversion wait on those modules; Excel, PDF and print are not built', 'phase': 9}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase9', counts.get('9'))
