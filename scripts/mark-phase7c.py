#!/usr/bin/env python3
"""Marks the Phase 7 slice C (requests, approvals, invoices, payments, delivery, performance)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's12-3': 'Category field on the supplier, set in the supplier form and shown as a chip on the card.',
    's12-5': 'Purchase requests: PR-xxxx with ingredient lines, quantities and estimated costs, raised from the suppliers screen.',
    's12-7': 'Approval step: purchasing.request raises a request, purchasing.approve (manager only) approves or rejects it, then it converts to a purchase order. A cook gets 403 on the decision.',
    's12-9': 'Supplier invoices with number, issue and due date, amount, optional purchase order link, and unpaid/partial/paid status.',
    's12-11': 'Payments against an invoice with method, reference and date; partial payments set the invoice to partial and the last one to paid. An overpayment is refused.',
    's12-13': 'Delivery status per purchase order (not shipped, in transit, delivered, returned) set from the orders list; receiving stamps received_at and marks it delivered.',
}

PARTIAL = {
    's12-4': 'Supplier products are stored (supplier_products: ingredient, unit cost, minimum order, preferred) with an API, and the supplier card counts them; there is no screen to edit the catalog yet.',
    's12-12': 'Performance is computed from the orders (count, received, on-time, late, average lead days, spend) at GET /api/suppliers/performance; no screen shows it yet.',
}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[[ x]\] `(s\d+-\d+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')
changed = 0
for i, line in enumerate(lines):
    m = row.match(line)
    if not m:
        continue
    item, label = m.group(1), m.group(2)
    if item in DONE:
        lines[i] = f'- [x] `{item}` {label} — ✅ done and working — {DONE[item]}'
        changed += 1
    elif item in PARTIAL:
        lines[i] = f'- [ ] `{item}` {label} — 🟡 partially working — {PARTIAL[item]}'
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
text = text.replace(
    'Section status: 🟡 partially working — Suppliers and purchase orders, receiving and waste work; supplier invoices, approvals and price comparison are not built',
    'Section status: 🟡 partially working — Suppliers, purchase orders, requests with approval, receiving, invoices and payments work; the supplier product catalog screen and a performance screen are not built')
PHASES.write_text(text, encoding='utf-8')

status = json.loads(STATUS.read_text(encoding='utf-8'))
for k, note in DONE.items():
    status[k] = {'status': 'done', 'note': note, 'phase': 7}
for k, note in PARTIAL.items():
    status[k] = {'status': 'partial', 'note': note, 'phase': 7}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase7', counts.get('7'))
