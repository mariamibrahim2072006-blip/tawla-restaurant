#!/usr/bin/env python3
"""Phase 11 slice B: multi-branch management (s22-1..s22-13)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's22-1': 'Branch profiles: the الفروع screen creates and edits a branch (name, code, phone, address, city, timezone, tax rate, service rate, working or stopped) through GET/POST /api/branches and PATCH /api/branches/:id, and lists each branch with its 30-day revenue, stock value, team size and low-stock count. A new branch starts with the full menu at standard prices and copies the main branch hours.',
    's22-2': 'Branch managers: POST /api/branches/:id/managers puts a manager account on a branch (users.branch_id) and DELETE takes them off; the المديرون والفريق tab lists the branch managers and offers the managers who are not on it yet.',
    's22-3': 'Branch-specific menus: branch_menu_items holds an availability flag per branch and item, and /api/bootstrap hides any dish a branch has switched off, so a dish can be sold in one branch and not another.',
    's22-4': 'Branch-specific pricing: the same table carries price_override, and /api/bootstrap serves the branch price in place of the menu price (keeping base_price for reference); the المنيو والأسعار tab edits both the price and the availability per item.',
    's22-5': 'Branch-specific inventory: stock already lives in branch_stock, every movement goes through branchMove, and the المخزون والتوصيل tab shows exactly what this branch holds with the low-stock ones marked. Cross-branch transfers now check the sending branch balance instead of the org total.',
    's22-6': 'Branch-specific staff: employees and users both carry branch_id, and the branch screen lists that branch\'s team and its login accounts separately from the other branches.',
    's22-7': 'Branch-specific working hours: branch_hours stores opens, closes and a closed flag for each weekday per branch, edited in ساعات العمل and read back in the restaurant timezone.',
    's22-9': 'Branch-specific tax settings: tax and service rates come from the branch (branchRates), used at payment, on storefront orders and when a delivery fee is recalculated, falling back to the restaurant settings when a branch has none. Verified: with the main branch at 10% tax a paid order of 45.00 + 5.40 service charged 5.04 tax, and the branch was put back to 14% after the test.',
    's22-11': 'Centralized management: one screen (الفروع) manages every branch - profile, hours, menu and prices, managers, staff, stock, delivery zones - plus creating a new branch, so the owner does not hop between screens.',
    's22-12': 'Cross-branch inventory transfers: /api/stock/transfers sends lines from one branch to another, moves branch_stock out of the sender, draws from batches and holds the transfer in_transit until it is received; the sending-branch balance is now checked before anything moves.',
    's22-13': 'Branch comparison reports: GET /api/branches/compare returns orders, revenue, average ticket, discounts, stock value and revenue share per branch for any window, rendered as a comparison table with share bars on the الفروع screen.',
}

PARTIAL = {
    's22-8': 'Branch-specific delivery zones: delivery_zones carries branch_id and the branch screen lists each branch\'s zones with their fee and ETA, but the delivery screen still offers every zone when an order is dispatched, so a zone is not yet restricted to its own branch.',
    's22-10': 'Branch-level analytics: the branches list and the comparison report give per-branch revenue, orders, average ticket, discounts and stock value, but the sales reports and the AI insights screens still aggregate every branch, so there is no branch filter inside those screens yet.',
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

anchor = "### §22 MULTI-BRANCH MANAGEMENT\n\n"
assert text.count(anchor) == 1
text = text.replace(anchor, anchor +
    "Section status: 🟡 partially working — branch profiles, managers, per-branch menu and pricing, per-branch stock and staff, working hours, branch tax and service rates, centralized management, cross-branch transfers and a comparison report are live; delivery zones are stored per branch but not enforced on dispatch, and the reports and insights screens do not filter by branch yet\n\n", 1)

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
for k, note in PARTIAL.items():
    status[k] = {'status': 'partial', 'note': note, 'phase': 11}
status['s22'] = {'status': 'partial', 'note': 'Branches, managers, per-branch menu/pricing/stock/staff/hours, branch tax, transfers and comparison are live; delivery zones are not enforced on dispatch and reports do not filter by branch', 'phase': 11}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase11', counts.get('11'))
