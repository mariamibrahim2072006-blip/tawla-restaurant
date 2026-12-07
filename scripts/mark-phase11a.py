#!/usr/bin/env python3
"""Phase 11 slice A: AI-powered restaurant intelligence (s20-1..s20-20)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's20-1': 'AI sales forecasting: GET /api/insights/forecast returns a 7-day (up to 30) revenue and order forecast built from each weekday\'s average over the last 8 weeks, adjusted by the trend of the last two weeks, with a low/high band and a confidence note; the التوقعات tab charts it and lists it day by day. It is a statistical forecast, not a learned model, and the screen says so, because 99 paid orders across 7 calendar days cannot train one honestly.',
    's20-2': 'Demand prediction: the same forecast returns expected orders per day, and every downstream number (ingredients, staffing, promotions) is driven from those predicted orders rather than from last week\'s actuals.',
    's20-3': 'Ingredient consumption forecasting: GET /api/insights/ingredients multiplies each item\'s average daily sales by its recipe quantities to give each ingredient\'s 7-day demand in its own unit (كجم، لتر، قطعة).',
    's20-4': 'Inventory optimization: every ingredient is scored with days of cover (stock / daily demand) and flagged عاجل under 3 days or فائض over 21 days, so over-buying is visible next to under-buying.',
    's20-5': 'Smart reorder recommendations: the suggested purchase quantity is forecast demand x 1.2 minus current stock, rounded, per ingredient; the manager reads the list and raises the purchase order in الموردين والمشتريات (the app recommends, it does not spend).',
    's20-6': 'Menu performance analysis: GET /api/insights/menu ranks every active item by units, revenue and share of the last 30 days and compares it with the 30 days before, so the الأصناف tab shows best sellers, declining items and dead weight.',
    's20-7': 'Dish profitability analysis: each item\'s margin is its price minus the real recipe cost (recipe quantity x ingredient cost_per_unit); items with no recipe are marked بدون وصفة and left out of the margin ranking instead of showing a fake 100%.',
    's20-8': 'Customer behavior insights: GET /api/insights/customers returns customer count, repeat rate, average orders and spend, the segment split (VIP، مخلص، جديد، متعرض للفقد، غير نشط) and the top spenders, computed from paid orders.',
    's20-9': 'Personalized food recommendations: GET /api/insights/recommend?customer_id= returns the customer\'s favourites and suggests popular dishes they have not tried; the العملاء tab has a customer picker that shows it.',
    's20-10': 'Smart promotions: GET /api/insights/promotion-ideas proposes concrete offers from the data (the slowest-selling dish, the quietest hour, overstocked ingredients with a dish that uses them) with the reason and the expected effect, and POST creates the promotion in one click - verified end to end, then the test promotion was deleted.',
    's20-11': 'Peak-hour prediction: GET /api/insights/peak-hours returns paid orders by hour and by weekday over 8 weeks and names the busiest hours; the الذروة والطاقم tab charts the hourly curve.',
    's20-12': 'Staff scheduling recommendations: GET /api/insights/staffing spreads the forecast orders over the opening hours using the real hourly profile and suggests how many people each hour needs (one per 8 orders), day by day. It recommends a plan; it does not write shifts.',
    's20-13': 'Waste reduction recommendations: GET /api/insights/waste lists ingredients with more than 21 days of cover and the cash tied up in them, plus the slowest items of the last 30 days, with advice to cut the next order or push the item in an offer.',
    's20-14': 'Automated business summaries: the daily cron writes a summary for the day that just closed (revenue, orders, average ticket, comparison with the same weekday last week, best sellers, waste cost, low stock, orders left open) into business_summaries, and the نظرة عامة tab lists the stored ones. Verified by a real cron run.',
    's20-15': 'Natural-language analytics assistant: POST /api/insights/ask answers a free-text question in Arabic from live data and returns which numbers it used; the اسأل tab has the box and the shortcut questions.',
    's20-16': 'What are the best-selling dishes this month: answered from paid order items since the first of the current month, with quantities and the revenue of the top dish.',
    's20-17': 'Which products have the highest profit margin: answered by ranking items on price minus recipe cost, lowest and highest, with the count of items that have no recipe so the gap is not hidden.',
    's20-18': 'Which ingredients need restocking: answered with the ingredients that cannot cover next week\'s forecast demand, the shortfall in each unit and the cost to cover it, plus anything already under its alert threshold.',
    's20-19': 'Which days generate the most revenue: answered from paid orders by weekday over 8 weeks, top three with revenue and orders and the weakest day.',
    's20-20': 'Why did sales decrease this week: answered by splitting the change against the previous week into the order-count effect and the average-ticket effect, then naming the categories that fell most; when there is no previous week it says so instead of inventing a cause.',
}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[[ x]\] `(s\d+-\d+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')
changed = 0
for i, line in enumerate(lines):
    m = row.match(line)
    if not m:
        continue
    key, title = m.group(1), m.group(2)
    if key in DONE:
        lines[i] = f'- [x] `{key}` {title} — ✅ done and working — {DONE[key]}'
        changed += 1
text = '\n'.join(lines)

anchor = "### §20 AI-POWERED RESTAURANT INTELLIGENCE\n\n"
assert text.count(anchor) == 1
text = text.replace(anchor, anchor +
    "Section status: ✅ done and working — forecasts, ingredient demand and reorders, menu margins, customer insights, per-customer suggestions, data-driven promotion ideas, peak hours, staffing plan, waste list, nightly summaries and a plain-language assistant all read live data; the forecast is statistical and says so, because her current data is one week of orders\n\n", 1)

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
    status[k] = {'status': 'done', 'note': note, 'phase': 11}
status['s20'] = {'status': 'done', 'note': 'Forecasting, ingredient demand, reorders, menu margins, customer insights, recommendations, promotion ideas, peak hours, staffing, waste, nightly summaries and the plain-language assistant are live on real data', 'phase': 11}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase11', counts.get('11'))
