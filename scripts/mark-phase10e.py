#!/usr/bin/env python3
"""Phase 10 slice E: feedback, complaints, tickets, communication history (s16-10..s16-13)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's16-10': 'Customer feedback: a customer rates a paid order from the tracking card on the storefront (1-5 stars and a comment, one review per order), and the التقييمات tab shows the average, the star distribution, the unreplied count and every review with a reply box; a reply is stored on the review and logged on the customer record (POST /api/public/reviews, GET /api/crm/reviews, POST /api/crm/reviews/:id/reply).',
    's16-11': 'Complaints: a complaint is a ticket with a category (شكوى، استفسار، ملاحظة، أخرى) and a priority (منخفضة إلى عاجلة), raised from the العملاء screen against a customer, filtered by status and shown with its priority chip (POST /api/crm/tickets, GET /api/crm/tickets).',
    's16-12': 'Support tickets: every ticket has a status (مفتوحة، قيد المعالجة، تم الحل، مغلقة), a message thread between the restaurant and the customer, and a status change that stamps the resolution time; a staff reply moves an open ticket to قيد المعالجة (GET/PATCH /api/crm/tickets/:id, POST /api/crm/tickets/:id/messages).',
    's16-13': 'Customer communication history: the customer profile carries a سجل التواصل that gathers every notification, ticket message and review reply sent to that customer, newest first (part of GET /api/crm/customers/:id).',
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

text = re.sub(
    r'Section status: 🟡 partially working — the customer book[^\n]*\n',
    'Section status: 🟡 partially working — the customer book, profiles, segments, lifetime value, frequency, average spend, retention, inactive customers, VIP, feedback, complaints, tickets and communication history are live; the campaign items (email, SMS, push, promotional, birthday, personalised, abandoned cart, reactivation) are still to build\n',
    text, count=1)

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
status['s16'] = {'status': 'partial', 'note': 'Customer book, profiles, segments, metrics, feedback, complaints, tickets and communication history are live; the campaign items remain', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
