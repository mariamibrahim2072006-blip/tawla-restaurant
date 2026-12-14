import json, re

CHANGES = {
 's9-2': ('✅ done and working', "The board is pushed, not polled: the server holds the request and answers the moment an order changes, so it lands in about a second. A 30 second poll stays as the fallback for a dropped connection."),
 's9-10': ('✅ done and working', "Allergens are edited on the dish in the menu screen, stored in product_allergens, and shown as a warning on the kitchen card and on the site."),
 's21-1': ('✅ done and working', "Notification centre in the header: unread badge, the last 40 notes, and mark all read. One row per person, so every staff member keeps their own count."),
 's21-2': ('✅ done and working', "Notes arrive over the same pushed channel as the boards; nothing is polled."),
 's21-3': ('⏸ deferred', "No email provider: the free transactional services need a domain or a paid plan, and the free SMTP relays are blocked from the serverless runtime. The row stays here so it can be switched on when she has a sender."),
 's21-4': ('⏸ deferred', "SMS costs money per message and needs a gateway account in her name; nothing is charged without her approval."),
 's21-5': ('⏸ deferred', "Mobile push needs a native app and a Firebase project; the browser notification covers the desk screens in the meantime."),
 's21-6': ('✅ done and working', "Browser notifications with a permission prompt and a switch in the notification centre; the note shows as a system notification when the tab is in the background."),
 's21-7': ('✅ done and working', "A new order from the site or the counter writes a note for the kitchen, the cashier and the manager, beeps on the kitchen board, and pushes the card onto it."),
 's21-8': ('✅ done and working', "When the kitchen accepts an order the status is pushed to the cashier, the waiter and the customer's tracking page."),
 's21-9': ('✅ done and working', "Ready writes a note to the cashier and the waiter, and a note in the customer's account."),
 's21-10': ('✅ done and working', "Assignment, pickup, delivery and failure all push; the customer is told when the order arrives or fails, and the manager when a delivery fails."),
 's21-11': ('✅ done and working', "A new booking, from the site or the phone, notifies the front desk, and the customer gets a confirmation in their account when they have one; confirming the booking sends them another note."),
 's21-12': ('✅ done and working', "The daily job reminds the guest and the front desk the day before, once per booking (stamped on reminder_at)."),
 's21-13': ('✅ done and working', "A paid bill notifies the manager and the customer."),
 's21-14': ('✅ done and working', "A refused payment (already paid, cancelled order, a double press on pay) notifies the cashier and the manager with the reason."),
 's21-15': ('✅ done and working', "When stock crosses its threshold, from a sale, an adjustment or a write-off, the manager gets one note per ingredient per day."),
 's21-16': ('✅ done and working', "Receiving a purchase order, full or partial, notifies the manager."),
 's21-17': ('✅ done and working', "The daily job sends each employee on tomorrow's shifts their own reminder, and the manager one digest of the day."),
 's21-18': ('✅ done and working', "A new review or a support ticket from a customer notifies the manager."),
 's28-1': ('✅ done and working', "A new order reaches the kitchen board in about a second over the pushed channel."),
 's28-2': ('✅ done and working', "Every status change is pushed with the order it belongs to."),
 's28-3': ('✅ done and working', "Item status, order status, priority and additions all push to the board."),
 's28-4': ('✅ done and working', "Table status, transfer and merge push, so the floor and the waiter screen follow the room."),
 's28-5': ('✅ done and working', "New bookings and booking status changes push to the reservations screen."),
 's28-6': ('✅ done and working', "A payment pushes to the orders list and the cashier screen."),
 's28-7': ('✅ done and working', "Stock adjustments, receipts and threshold crossings push to the stock screen."),
 's28-8': ('✅ done and working', "Delivery assignment, pickup, delivery and failure push."),
 's28-9': ('✅ done and working', "Notifications themselves are pushed, so the bell updates without asking."),
}

path = 'docs/PHASES.md'
src = open(path, encoding='utf-8').read().split('\n')
line_re = re.compile(r'^- \[( |x)\] `((?:s|sec)\d+-\d+)` (.*)$')
phase_re = re.compile(r'^## Phase (\d+)')
changed = 0
phase = None
phase_of = {}
for i, line in enumerate(src):
    m = phase_re.match(line)
    if m:
        phase = int(m.group(1))
        continue
    m = line_re.match(line)
    if not m:
        continue
    mark, sid, rest = m.groups()
    phase_of[sid] = phase
    if sid not in CHANGES:
        continue
    status, note = CHANGES[sid]
    title = rest.split(' — ')[0]
    box = 'x' if status.startswith('✅') else ' '
    src[i] = f'- [{box}] `{sid}` {title} — {status} — {note}'
    changed += 1
print('rewritten lines:', changed)

# Recompute totals and the phase table from the file itself.
def status_of(line):
    if '— ✅ done and working' in line: return 'done'
    if '— 🟡 partially working' in line: return 'partial'
    if '— 🔧 in progress' in line: return 'progress'
    if '— ⏸ deferred' in line: return 'deferred'
    if '— ⬜ not started' in line: return 'todo'
    return 'todo'

counts = {'done': 0, 'partial': 0, 'progress': 0, 'deferred': 0, 'todo': 0}
per_phase = {}
phase = None
for line in src:
    m = phase_re.match(line)
    if m:
        phase = int(m.group(1))
        per_phase.setdefault(phase, {'items': 0, 'done': 0, 'partial': 0, 'progress': 0, 'deferred': 0, 'todo': 0})
        continue
    m = line_re.match(line)
    if not m or phase is None:
        continue
    st = status_of(line)
    counts[st] += 1
    per_phase[phase]['items'] += 1
    per_phase[phase][st] += 1

total = sum(counts.values())
print(counts, 'total', total)

new_totals = [
    '| Status | Items |',
    '| --- | --- |',
    f'| ✅ done and working | {counts["done"]} |',
    f'| 🟡 partially working | {counts["partial"]} |',
    f'| 🔧 in progress | {counts["progress"]} |',
    f'| ⏸ deferred | {counts["deferred"]} |',
    f'| ⬜ not started | {counts["todo"]} |',
    f'| **all** | {total} |',
]

new_phase_table = [
    '| Phase | Scope | Items | Done | In progress | Not started |',
    '| --- | --- | --- | --- | --- | --- |',
]
scopes = {}
for line in src:
    m = re.match(r'^\| (\d+) \| (.*?) \| \d+ \|', line)
    if m:
        scopes[int(m.group(1))] = m.group(2)
for p in sorted(per_phase):
    d = per_phase[p]
    new_phase_table.append(
        f'| {p} | {scopes.get(p, "")} | {d["items"]} | {d["done"]} | {d["partial"] + d["progress"] + d["deferred"]} | {d["todo"]} |'
    )

# Replace the two tables.
out = []
i = 0
while i < len(src):
    if src[i] == '| Status | Items |':
        out.extend(new_totals)
        i += 1
        while i < len(src) and src[i].startswith('|'):
            i += 1
        continue
    if src[i] == '| Phase | Scope | Items | Done | In progress | Not started |':
        out.extend(new_phase_table)
        i += 1
        while i < len(src) and src[i].startswith('|'):
            i += 1
        continue
    out.append(src[i])
    i += 1

open(path, 'w', encoding='utf-8').write('\n'.join(out))

# Keep the status file in step.
data = json.load(open('docs/ledger-status.json', encoding='utf-8'))
word = {'✅ done and working': 'done', '🟡 partially working': 'partial', '🔧 in progress': 'in-progress', '⏸ deferred': 'deferred', '⬜ not started': 'not-started'}
for sid, (status, note) in CHANGES.items():
    data[sid] = {'status': word[status], 'note': note, 'phase': phase_of.get(sid, 6)}
json.dump(data, open('docs/ledger-status.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('ledger-status.json updated for', len(CHANGES), 'items')
