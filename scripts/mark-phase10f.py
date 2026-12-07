#!/usr/bin/env python3
"""Phase 10 slice F: campaigns (s16-14..s16-21)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's16-17': 'Promotional campaigns: a campaign is built in the الحملات tab with a channel, an audience, a message and an optional schedule; the عرض على الموقع channel publishes the offer to the storefront immediately and every customer sees it above the menu (GET /api/public/offers), verified live on /site.',
}

PARTIAL = {
    's16-14': 'Email campaigns: the campaign engine is live - audience, per-recipient personalisation, queue log, marketing opt-in respected (GET/POST /api/crm/campaigns, POST /api/crm/campaigns/:id/queue) - but no email provider is connected, so email messages are recorded as queued and nothing leaves the system; the screen says so.',
    's16-15': 'SMS campaigns: same engine and queue log as email, and the opt-in rule applies; no SMS gateway is connected, so messages stay queued and are not delivered.',
    's16-16': 'Push notifications: the in-app notification is written to each recipient in the queue step (real, visible in the customer notification feed), but there is no web-push subscription or provider, so nothing reaches a phone or browser.',
    's16-18': 'Birthday offers: the عيد ميلاد هذا الشهر audience is computed live from customer birthdays and the campaign can be built, queued and logged for it; there is no daily scheduler, so it is not fired automatically on the day.',
    's16-19': 'Personalised discounts: each queued message is personalised per recipient ({name} is replaced with the customer name) and targeted by segment (VIP, متكرر, جديد, على وشك الفقد, غير نشط, سلة متروكة, عيد ميلاد, لهم بريد); there is no per-customer discount code or price rule yet.',
    's16-20': 'Abandoned cart recovery: the سلة متروكة audience is built from unpaid open orders older than two hours and a campaign can be queued and logged against it; nothing fires automatically and no message is delivered without a provider.',
    's16-21': 'Customer reactivation: the على وشك الفقد and غير نشط audiences come from the live segment logic and a campaign can be queued and logged for them; no automatic trigger and no delivery without a provider.',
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
    elif key in PARTIAL:
        lines[i] = f'- [ ] `{key}` {title} — 🟡 partially working — {PARTIAL[key]}'
        changed += 1
text = '\n'.join(lines)

text = re.sub(
    r'Section status: 🟡 partially working — the customer book[^\n]*\n',
    'Section status: 🟡 partially working — the customer book, profiles, segments, lifetime value, frequency, average spend, retention, inactive customers, VIP, feedback, complaints, tickets, communication history and the campaign engine are live, and a promotional offer publishes to the storefront for real; email, SMS and push are prepared, queued and logged but no provider is connected so they do not leave the system, and birthday, abandoned cart and reactivation campaigns need a scheduler to fire on their own\n',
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
for k, note in PARTIAL.items():
    status[k] = {'status': 'partial', 'note': note, 'phase': 10}
status['s16'] = {'status': 'partial', 'note': 'Customer book, profiles, segments, metrics, feedback, complaints, tickets, communication history and the campaign engine are live; a promotional offer publishes to the storefront, while email/SMS/push have no provider and birthday, abandoned cart and reactivation need a scheduler', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
