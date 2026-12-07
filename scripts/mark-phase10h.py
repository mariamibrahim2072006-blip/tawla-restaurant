#!/usr/bin/env python3
"""Phase 10 slice H: promotions, combos, campaigns, content and SEO (s18-1..s18-15)."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
    's18-1': 'Discount management: one place holds every automatic discount (the العروض والكومبو screen) with a name, a type, a scope, a validity window, a priority and a stackable flag, plus the manual discount at the cashier and the coupon codes; each offer shows its status, how many times it fired and what it cost (GET/POST /api/promotions).',
    's18-2': 'Percentage discounts: a percent offer on the whole order, one item or one category, applied by the engine at the cashier and on the storefront and stored on the order as promotion_discount.',
    's18-3': 'Fixed discounts: a fixed-amount offer on the order, an item or a category, capped at the basket it applies to so it can never exceed the bill.',
    's18-4': 'Buy One Get One: an اشترِ X واحصل Y offer on an item (or a whole category) where every completed cycle gives free units at that item price, verified at 2+1 on كفتة (185.00 off three units).',
    's18-5': 'Happy hour: any offer can carry a time-of-day window and a weekday list, read in the restaurant timezone, and the screen shows whether it is يعمل الآن or خارج وقته right now.',
    's18-6': 'Seasonal promotions: any offer can carry a start and an end date, and the engine ignores it outside that window on both the POS and the storefront.',
    's18-7': 'Combo meals: a menu item flagged as a combo with its parts in combo_items, sold at its own price and shown in the الكومبو tab; ordering it takes the components\' ingredients out of stock by recipe (GET/POST /api/combos).',
    's18-8': 'Bundle offers: a bundle is built the same way as a combo - several items sold together at one price, with the components tracked for stock - and the screen manages both in the same tab.',
    's18-9': 'Promo code generation: a coupon code is generated automatically when the manager leaves the field empty, checked for collisions, and kept to letters, digits and dashes (POST /api/coupons).',
    's18-10': 'Coupon usage limits: a total usage cap, a per-customer cap, a minimum spend, a start and end date and an on/off switch, all enforced in one validator before the order is written or paid.',
    's18-11': 'Campaign scheduling: a campaign carries a scheduled time, and the daily cron queues every campaign whose time has come (verified: a scheduled in-app campaign fired from the cron run, reached 11 recipients and published its offer to the site).',
    's18-13': 'Banner management: banners with a title, subtitle, image, link, position (أعلى الصفحة، فوق المنيو، أسفل الصفحة), a date window, a sort order and a show/hide switch; active ones render on the storefront inside their window (GET/POST /api/site/banners, GET /api/public/banners).',
    's18-14': 'Homepage content management: the restaurant name, the hero title and subtitle, the about text, phone, address and working hours are edited in الموقع والمحتوى and served to the storefront through /api/public/settings, with the built-in copy as the fallback.',
    's18-15': 'SEO settings: page title, description, keywords and share image are edited in the SEO tab and applied to the page, and the site serves /sitemap.xml and /robots.txt from the API; the page itself is a client-side app, so the tags are set when the page loads rather than pre-rendered.',
}

PARTIAL = {
    's18-12': 'Campaign analytics: every campaign returns its recipient count, how many sends are queued, how many notifications it wrote, the coupon it carries with its redemptions and value, and the promotion it carries with its uses (GET /api/crm/campaigns); the campaigns list shows the recipient count only, so there is no dedicated analytics view yet.',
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

anchor = "### §18 MARKETING & PROMOTIONS\n\n"
assert text.count(anchor) == 1
text = text.replace(anchor, anchor +
    "Section status: 🟡 partially working — the promotions engine (percent, fixed, BOGO, happy hour, seasonal), combos and bundles, promo codes with limits, scheduled campaigns fired by the daily cron, banners, homepage content and SEO settings are live; campaign analytics are computed and returned but have no dedicated screen yet\n\n", 1)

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
status['s18'] = {'status': 'partial', 'note': 'Promotions, combos, promo codes, scheduled campaigns, banners, homepage content and SEO are live; campaign analytics need their own screen', 'phase': 10}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, totals, 'phase10', counts.get('10'))
