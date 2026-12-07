#!/usr/bin/env python3
"""Phase 10 slice G: loyalty, tiers, coupons, gift cards, referrals (s17-1..s17-13)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's17-1': 'Points per purchase: every paid order earns points at the customer tier rate on the money actually paid (after coupon and points discounts), recorded once per order with an order link, a 12-month expiry date and the balance after (POST /api/orders/:id/pay).',
    's17-2': 'Reward tiers: four tiers are seeded with an earn rate and a point value (برونزي ١ نقطة/ج.م و٠٫٠٥ ج.م للنقطة، فضي ١٫٢٥ و٠٫٠٦، ذهبي ١٫٥ و٠٫٠٧، بلاتيني ٢ و٠٫٠٨), and both rates are applied in the points maths (GET /api/loyalty/tiers).',
    's17-3': 'Bronze, Silver, Gold, Platinum: the tier is set from lifetime points and moves up automatically the moment a purchase crosses the next threshold (silver ٥٠٠، ذهبي ٢٠٠٠، بلاتيني ٥٠٠٠), shown as a chip in the members table and on the customer account.',
    's17-4': 'Redeem points: the cashier enters how many points to use at collection, they are converted at the tier value, capped by the balance and by what is left on the bill, taken off before service and tax, and deducted from the account only once the sale is recorded (POST /api/loyalty/preview, POST /api/orders/:id/pay).',
    's17-5': 'Birthday rewards: a daily platform cron grants ١٠٠ إلى ٢٥٠ نقطة حسب المستوى to every member whose birthday falls in the current month, once per year, and stamps the year so it cannot repeat; the same run is on a button in the screen (GET /api/cron/daily, POST /api/loyalty/birthday-run).',
    's17-6': 'Referral system: every member gets a referral code (TWLxxxxx), a manager registers who invited whom, and when the invited customer pays their first order both sides are credited (١٠٠ للمُحيل و٥٠ للمُحال) exactly once (POST /api/loyalty/referrals/claim).',
    's17-7': 'Referral tracking: the الإحالات tab lists every code with how many it invited and how many were rewarded, and every registered referral with its referrer and whether it qualified (paid an order) or is still waiting (GET /api/loyalty/referrals).',
    's17-8': 'Membership benefits: the tier carries real benefits in the points maths (faster earning and a higher point value as the customer moves up) and its benefit line is shown with the tier; there are no separate perks such as free delivery yet.',
    's17-9': 'Coupons: percent, fixed and free-delivery codes with a minimum spend, a total usage cap, a per-customer cap, a start and end date, auto-generated codes, an on/off switch, and one place that enforces every rule; a code is applied at the cashier and on the storefront, counted once when the order is paid (GET/POST /api/coupons, POST /api/coupons/validate, PATCH/DELETE /api/coupons/:id).',
    's17-10': 'Gift cards: a card is issued with a value and an optional customer, redeemed as a payment method of its own at the cashier (part or all of the bill, with the rest on cash/card/wallet), its balance and status follow every use, and it can be voided (GET/POST /api/gift-cards, POST /api/gift-cards/redeem, PATCH /api/gift-cards/:id).',
    's17-11': 'Loyalty transaction history: every account keeps its full history - earn, redeem, adjust, expire, birthday, referral, signup - with the reason, the order code, the note, the balance after and the date, shown in the customer account panel (GET /api/loyalty/accounts/:customerId).',
    's17-12': 'Expiration rules: earned points carry a 12-month expiry and the daily cron expires them against the live balance, marking the earning row so nothing expires twice and writing an expire entry with the amount taken (GET /api/cron/daily, POST /api/loyalty/expire-run).',
    's17-13': 'Fraud prevention: a coupon cannot be used past its per-customer cap, a customer cannot refer themselves, a referral is only accepted before the invited customer pays their first order and only once, points cannot be redeemed beyond the balance or the bill, and a manual points adjustment is capped at ١٠٠٠٠, needs a written reason and is written to the audit log.',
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
    r'Section status: [^\n]*\n\n- \[[ x]\] `s17-1`',
    'Section status: ✅ done and working — points per purchase, four tiers with automatic upgrades, redemption at the cashier, birthday rewards and point expiry on a daily cron, referral codes with tracking, coupons with limits, gift cards, full transaction history and the fraud guards are all live\n\n- [ ] `s17-1`',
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
status['s17'] = {'status': 'done', 'note': 'Points, tiers, redemption, birthday rewards, expiry, referrals, coupons, gift cards, history and fraud guards are live', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
