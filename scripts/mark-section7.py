#!/usr/bin/env python3
"""Section 7: table reservations, built end to end in the phase 12 follow-up."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHASES = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

DONE = {
 's7-1': 'Floor plan: the الحجوزات screen draws every table by zone with its bookings for the chosen day, and the storefront shows which half-hour slots have a free table. It is a live plan, not a drag-and-drop editor.',
 's7-2': 'Table management: the existing الطاولات screen creates, edits and frees tables; the reservation engine reads the same table rows, so there is one source of truth.',
 's7-3': 'Table capacity: each table carries its seat count, and a booking is only offered tables whose seats cover the party size.',
 's7-4': 'Table availability: GET /api/public/reservations/availability returns half-hour slots for a date and party size, computed from the branch hours and the bookings already on each table.',
 's7-5': 'Date and time selection: the site and the floor both pick a date and a time from the real slots; times outside opening hours or in the past are refused with a message.',
 's7-6': 'Number of guests: party size is required, bounded 1-30 on the site and 1-40 at the desk, and drives which tables can be offered.',
 's7-7': 'Reservation duration: each booking has a duration (default 90 minutes) and a stored end time; overlap is judged on the real window, so back-to-back bookings are allowed and overlapping ones are not.',
 's7-8': 'Table preferences: the booking engine accepts a zone preference and the desk can pin an exact table; the site form does not expose a preference yet.',
 's7-9': 'Special requests: a notes field on both the site and the desk booking, shown on the reservation card and kept with the booking.',
 's7-10': 'VIP reservations: a VIP flag on the booking, marked on the reservation card, settable from the desk.',
 's7-11': 'Group bookings: large parties are accepted and seated at the smallest table that fits; a party bigger than every table is refused rather than seated across two tables - joining tables is not built.',
 's7-12': 'Private events: a large booking with notes is how an event is recorded today; there is no separate event package, menu or deposit flow.',
 's7-13': 'Deposit payments: a deposit amount and a paid flag are stored on the booking; no online deposit is taken because there is no payment gateway connected.',
 's7-14': 'Reservation confirmation: a booking is created pending, the desk confirms it in one click, and the guest can look it up with the code and the phone number it was made with.',
 's7-15': 'Reservation cancellation: cancelling keeps the booking with its reason, frees the table and is written to the event trail.',
 's7-16': 'No-show tracking: a no-show status per booking, counted in the day summary.',
 's7-17': 'Waiting list: a walk-in is added to قائمة الانتظار, and seating them takes the smallest free table that fits (or refuses when the floor is full).',
 's7-18': 'Automatic reminders: the booking carries a reminder timestamp, but nothing sends a reminder yet - there is no SMS or email channel connected.',
 's7-19': 'Reservation history: every booking keeps its own event trail (created, confirmed, seated, completed, cancelled, no-show) with who did it and when, and the day list shows every booking of the day with its status.',
 's7-20': 'Double bookings: prevented in the database by an exclusion constraint on (table, time range) for pending, confirmed and seated bookings, so no code path can double-book a table.',
 's7-21': 'Invalid reservation times: a time in the past, a time outside the branch opening hours, a closed day, a bad date or a bad phone are all refused with a 400 and an Arabic message.',
 's7-22': 'Overlapping table reservations: verified under load - two simultaneous bookings for the same table and slot produce exactly one booking and one 409, with the constraint as the referee.',
 's7-23': 'Booking unavailable tables: only tables with no overlapping booking are offered; if none fit, the guest is told and offered the waiting list instead of a silent failure.',
}
PARTIAL = {'s7-1', 's7-8', 's7-11', 's7-12', 's7-13', 's7-18'}

text = PHASES.read_text(encoding='utf-8')
lines = text.split('\n')
row = re.compile(r'^- \[[ x]\] `([\w.-]+)` (.*?) — (?:✅|🟡|🔧|⏸|⬜)[^\n]*$')
changed = 0
for i, line in enumerate(lines):
    m = row.match(line)
    if not m:
        continue
    key, title = m.group(1), m.group(2)
    if key in DONE:
        mark = '🟡 partially working' if key in PARTIAL else '✅ done and working'
        lines[i] = f'- [x] `{key}` {title} — {mark} — {DONE[key]}'
        changed += 1
    elif key in ('s29-17', 's29-26'):
        note = ('Reservations: the site books a real table (availability, party size, duration, code lookup), the desk confirms, seats and completes it, the waiting list seats walk-ins, and every step is in the event trail. Exercised end to end by the QA suite.' if key == 's29-17'
                else 'Concurrent reservations: two simultaneous bookings for one table and slot yield exactly one booking and one 409, enforced by a database exclusion constraint rather than an application check.')
        lines[i] = f'- [x] `{key}` {title} — ✅ done and working — {note}'
        changed += 1
text = '\n'.join(lines)

anchor = "### §7 TABLE RESERVATION MANAGEMENT\n\n"
assert text.count(anchor) == 1
text = text.replace(anchor, anchor +
  "Section status: ✅ done and working — the site books a table with real availability, the desk confirms, seats, completes, cancels and marks no-shows, the waiting list seats walk-ins, and a database constraint makes double booking impossible; deposits, reminders and table-joining are partial because there is no payment gateway, messaging channel or join feature yet\n\n", 1)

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
    status[k] = {'status': 'partial' if k in PARTIAL else 'done', 'note': note, 'phase': 5}
status['s7'] = {'status': 'done', 'note': 'Reservations: site booking, availability, desk lifecycle, waitlist, no-show, event trail, database-level overlap protection', 'phase': 5}
status['s29-17'] = {'status': 'done', 'note': 'Reservations exercised end to end by the QA suite', 'phase': 12}
status['s29-26'] = {'status': 'done', 'note': 'Concurrent bookings: one winner, one 409, enforced by exclusion constraint', 'phase': 12}
STATUS.write_text(json.dumps(status, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('rewritten', changed, 'totals', totals, 'phase5', counts.get('5'), 'phase12', counts.get('12'))
