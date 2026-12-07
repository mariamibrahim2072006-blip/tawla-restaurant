#!/usr/bin/env python3
"""Phase 11 slice C: super admin and system management (s23-1..s23-17)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's23-1': 'Manage restaurant accounts: إدارة المنصة lists every restaurant account with its branches, users, orders, plan and subscription status, and lets the owner rename it, change its currency and timezone, or suspend it (which stops its branches and marks its subscription suspended) through GET /api/platform/accounts and PATCH /api/platform/accounts/:id.',
    's23-2': 'Create branches: a branch is created from the الفروع screen or POST /api/branches with its code, profile, tax and service rates, and is seeded with the full menu at standard prices and the main branch hours.',
    's23-3': 'Suspend or activate branches: each branch carries an active flag edited on its profile, and suspending a restaurant account stops all of its branches at once; the branches list shows which ones are stopped.',
    's23-4': 'Manage subscriptions: GET /api/platform/subscription lists every subscription with its plan and status, and POST records a new one (trialing، active، past_due، suspended، cancelled) with its renewal date; the current subscription and its renewal show on the overview.',
    's23-5': 'Manage subscription plans: plans carry a price, branch and user limits and a feature map, seeded with الأساسية / الاحترافية / المؤسسات and editable or extendable through GET/POST /api/platform/plans, with the subscriber count per plan.',
    's23-6': 'Usage monitoring: the overview returns live usage across the platform - restaurant accounts, branches (with how many are running), login accounts, paid orders and their revenue, customers, and API calls and errors in the last 24 hours.',
    's23-7': 'System-wide analytics: one place totals the whole platform (orders, revenue, customers, branches, API traffic). It is a summary dashboard; there are no per-account trend charts yet.',
    's23-8': 'User management: the المستخدمون tab lists the real login accounts (the staff table the PIN login checks), creates a new one with a role and a hashed PIN, changes a role, suspends or reactivates an account and resets its PIN. Verified end to end: a created cashier could sign in and got the cashier permissions without the platform console, and after suspension the same PIN returned 401.',
    's23-9': 'Role management: GET /api/platform/roles returns every role with its base permissions, its overrides and its effective list, and PUT /api/platform/roles/:role replaces the permission set of a role.',
    's23-10': 'Permission management: per-permission toggles are stored in role_permission_overrides and merged over the built-in matrix on every request before authorization runs, so a change applies on the server, not just in the UI. Verified: cashier cut from 13 permissions to 5 lost menu.write and got it back on restore.',
    's23-11': 'Platform settings: GET/PUT /api/platform/settings read and write the platform.* keys in the settings table, separate from the restaurant settings the staff see.',
    's23-12': 'Feature toggles: feature_flags holds storefront.ordering، storefront.reservations، ai.insights and multi_branch with on/off switches, and the flag is enforced in the API - with storefront ordering off a real storefront order was refused with 503 and the message to call instead, then switched back on.',
    's23-13': 'Audit logs: every sensitive action already writes to audit_logs; the سجل العمليات tab reads them newest first with the actor, entity, IP and time, and can filter by action name.',
    's23-14': 'System health: GET /api/platform/health times a real database round trip, reports the database size, the row counts (orders, items, menu, ingredients, users, audit), the Node version, the deployment region and commit, and the last recorded snapshot.',
    's23-15': 'API monitoring: every API request is timed and recorded in api_events (every write and every error, plus a 10% sample of reads), and the مراقبة الـAPI tab shows 24-hour totals, error count, average and p95 latency, the busiest paths and the latest errors.',
    's23-16': 'Backup status: the platform shows the last snapshot and records a new logical snapshot (row counts and database size) on demand into system_snapshots, and states plainly that the real backups are the continuous point-in-time restore Neon keeps, not these rows.',
    's23-17': 'Integration status: GET /api/platform/integrations reports what is actually wired by checking for the keys each provider needs - database, email sender, SMS, push, online payment gateway, WhatsApp - and says what happens without each one.',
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

anchor = "### §23 SUPER ADMIN & SYSTEM MANAGEMENT\n\n"
assert text.count(anchor) == 1
text = text.replace(anchor, anchor +
    "Section status: ✅ done and working — a platform console manages accounts, plans and subscriptions, login accounts, role and per-permission rights enforced on the server, feature flags enforced in the API, audit logs, health, API latency and errors, snapshots and integration status; system-wide analytics is a summary dashboard without trend charts\n\n", 1)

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
status['s23'] = {'status': 'done', 'note': 'Platform console: accounts, plans, subscriptions, users, roles and permissions, flags, audit, health, API monitoring, snapshots, integrations', 'phase': 11}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase11', counts.get('11'))
