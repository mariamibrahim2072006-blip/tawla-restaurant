#!/usr/bin/env python3
"""Phase 10 slice D: CRM customer book, segments and metrics (s16-1..s16-9)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's16-1': 'Customer database: a دفتر العملاء screen lists every customer with phone, orders, total spend and last order, searchable by name or phone, and every web order adds or matches the customer by phone (GET /api/crm/customers, POST /api/crm/customers).',
    's16-2': 'Customer segmentation: six segments computed from paid orders with the rule shown on screen — VIP, متكرر, جديد, على وشك الفقد, غير نشط, بلا طلبات — filterable from the book and counted on the segments tab (GET /api/crm/overview).',
    's16-3': 'Customer profiles: a profile per customer with total spend, order count, average ticket, last order, segment, recent orders, reviews, tickets and loyalty points, and editable email, birthday, tags and notes saved to the customer record (GET/PATCH /api/crm/customers/:id).',
    's16-4': 'Customer lifetime value: the average lifetime spend per customer is calculated from paid orders and shown on the segments tab, with the top customers by spend listed.',
    's16-5': 'Purchase frequency: average orders per customer, computed from paid orders and shown next to the customer count.',
    's16-6': 'Average spending: average ticket per customer from their own paid orders, on both the book and the profile.',
    's16-7': 'Customer retention: the repeat rate — the share of customers with more than one paid order — is calculated and shown on the segments tab.',
    's16-8': 'Inactive customer identification: customers with no paid order for 30 days are flagged على وشك الفقد and 60 days غير نشط, each with its count and total spend, and filterable from the book.',
    's16-9': 'VIP customers: a customer who spent 1000 ج.م or more, or made 3 orders or more, is marked VIP, with a badge in the book, on the profile and a count on the segments tab.',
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
    '### §16 CRM & CUSTOMER RELATIONSHIP MANAGEMENT\n',
    '### §16 CRM & CUSTOMER RELATIONSHIP MANAGEMENT\n\nSection status: 🟡 partially working — the customer book, profiles, segments, lifetime value, frequency, average spend, retention, inactive customers and VIP are live; feedback, complaints, tickets, communication history and campaigns are still to build\n',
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
status['s16'] = {'status': 'partial', 'note': 'Customer book, profiles, segments, LTV, frequency, average spend, retention, inactive and VIP are live; feedback, complaints, tickets, communication history and campaigns remain', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
