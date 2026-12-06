#!/usr/bin/env python3
"""Generate docs/PHASES.md: every spec item mapped to a phase with a status.

Sources:
  /downloads/restaurant-spec-5d090327.txt        (sections 1-32)
  /downloads/restaurant-security-spec-cebacbb7.txt (section 33)

Statuses live in docs/ledger-status.json so they survive regeneration:
  { "s5-3": {"status": "done", "note": "..."} }
Statuses: not-started | in-progress | done | partial | deferred
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPEC = Path('/downloads/restaurant-spec-5d090327.txt')
SEC = Path('/downloads/restaurant-security-spec-cebacbb7.txt')
OUT = ROOT / 'docs' / 'PHASES.md'
STATUS = ROOT / 'docs' / 'ledger-status.json'

# Which phase of her 12-phase plan owns each spec section.
PHASE_OF = {
    1: 1, 2: 1, 3: 3, 4: 3, 5: 4, 6: 4, 7: 5, 8: 5, 9: 6, 10: 5, 11: 7, 12: 7,
    13: 8, 14: 9, 15: 10, 16: 10, 17: 10, 18: 10, 19: 9, 20: 11, 21: 6, 22: 11,
    23: 11, 24: 2, 25: 1, 26: 1, 27: 1, 28: 6, 29: 12, 30: 12, 31: 12, 32: 1,
}
SEC_PHASE = 2  # section 33 security: built from phase 2, audited in phase 12

PHASE_NAMES = {
    1: 'Architecture, database design, design system',
    2: 'Auth, users, roles, permissions, organizations, branches',
    3: 'Public website, menu, products, customer portal, cart',
    4: 'Ordering, checkout, payments, order tracking',
    5: 'Reservations, tables, POS, waiter app',
    6: 'Kitchen display and real-time',
    7: 'Inventory, recipes, suppliers, procurement',
    8: 'Employees, HR, attendance, shifts, payroll',
    9: 'Finance, accounting, expenses, reports',
    10: 'Delivery, CRM, marketing, coupons, loyalty',
    11: 'AI analytics, multi-branch, super admin',
    12: 'Security audit, testing, optimization, docs, deployment',
}

STATUS_LABEL = {
    'done': '✅ done and working',
    'partial': '🟡 partially working',
    'in-progress': '🔧 in progress',
    'deferred': '⏸ deferred',
    'not-started': '⬜ not started',
}

# Main spec: section titles are ALL CAPS ("02. COMPLETE SYSTEM ARCHITECTURE").
# Sub-headings and numbered rules are title case, so they stay as items.
MAIN_RE = re.compile(r'^(\d{1,2})\.\s+([^a-z]{3,})$')
# Security spec: numbered title-case headers without a trailing period; the
# acceptance criteria under 19 are sentences ending with '.', so they stay items.
SEC_RE = re.compile(r'^(\d{1,2})\.\s+([A-Z][A-Za-z0-9 &,\'\-()/\.\+:]{2,}[^.])\s*$')


def parse(path, prefix, header_re):
    """Return [{no, title, items}] for one spec file."""
    sections = []
    cur = None
    for raw in path.read_text(encoding='utf-8').splitlines():
        line = raw.rstrip()
        m = header_re.match(line.strip())
        if m and len(line.strip()) < 90:
            cur = {'no': int(m.group(1)), 'title': m.group(2).strip(), 'items': []}
            sections.append(cur)
            continue
        s = line.strip()
        if cur is None:
            continue
        if s.startswith('* ') or s.startswith('- '):
            text = s[2:].strip()
            if text:
                cur['items'].append(text)
        elif s and not s.startswith('=') and len(cur['items']) and not s.startswith('#'):
            # continuation of a wrapped bullet, or plain prose: only fold prose
            # into the previous bullet when it clearly wraps (no terminal period
            # and previous item looks incomplete). Prose lines are dropped.
            prev = cur['items'][-1]
            if not prev.endswith(('.', ':', '؟', '!')) and len(s) < 80 and s[0].islower():
                cur['items'][-1] = prev + ' ' + s
    for sec in sections:
        sec['prefix'] = prefix
    return sections


def main():
    main_sections = parse(SPEC, 's', MAIN_RE)
    sec_sections = [x for x in parse(SEC, 'sec', SEC_RE) if x['no'] <= 19]
    raw = json.loads(STATUS.read_text()) if STATUS.exists() else {}
    overrides = {k: v for k, v in raw.items() if not k.startswith('_')}
    sec_defaults = raw.get('_section_defaults', {})

    rows = []  # (phase, sec_key, sec_title, [(item_id, text, status, note)])
    for sec in main_sections:
        phase = PHASE_OF.get(sec['no'], 1)
        items = []
        dkey = f"{sec['prefix']}{sec['no']}"
        default = sec_defaults.get(dkey, {})
        for i, text in enumerate(sec['items'], 1):
            iid = f"{sec['prefix']}{sec['no']}-{i}"
            o = overrides.get(iid, default)
            note = '' if o is default else o.get('note', '')
            items.append((iid, text, o.get('status', 'not-started'), note))
        rows.append((phase, f"§{sec['no']}", sec['title'], items,
                     default.get('status'), default.get('note', '')))
    for sec in sec_sections:
        items = []
        dkey = f"sec{sec['no']}"
        default = sec_defaults.get(dkey, {})
        for i, text in enumerate(sec['items'], 1):
            iid = f"{sec['prefix']}{sec['no']}-{i}"
            o = overrides.get(iid, default)
            note = '' if o is default else o.get('note', '')
            items.append((iid, text, o.get('status', 'not-started'), note))
        rows.append((SEC_PHASE, f"§33.{sec['no']}", sec['title'], items,
                     default.get('status'), default.get('note', '')))

    counts = {k: 0 for k in STATUS_LABEL}
    for r in rows:
        items = r[3]
        for _, _, st, _ in items:
            counts[st] = counts.get(st, 0) + 1

    out = []
    out.append('# Tawla — spec ledger')
    out.append('')
    out.append('Every item from the client spec (32 sections) and the security spec '
               '(section 33), mapped to one of her 12 phases and given a status. '
               'Nothing is deleted: an item that is dropped or postponed keeps its '
               'row and gets `deferred` plus the reason.')
    out.append('')
    out.append('Statuses: ✅ done and working (frontend wired to the real API and DB, '
               'verified) · 🟡 partially working · 🔧 in progress · ⏸ deferred (reason given) · '
               '⬜ not started.')
    out.append('')
    out.append('Generated by `scripts/gen-ledger.py` from the spec files; statuses are '
               'kept in `docs/ledger-status.json`.')
    out.append('')
    out.append('## Totals')
    out.append('')
    out.append('| Status | Items |')
    out.append('| --- | --- |')
    for k, label in STATUS_LABEL.items():
        out.append(f'| {label} | {counts.get(k, 0)} |')
    out.append(f'| **all** | **{sum(counts.values())}** |')
    out.append('')
    out.append('## Phases')
    out.append('')
    out.append('| Phase | Scope | Items | Done | In progress | Not started |')
    out.append('| --- | --- | --- | --- | --- | --- |')
    for ph in sorted(PHASE_NAMES):
        ph_rows = [r for r in rows if r[0] == ph]
        tot = sum(len(r[3]) for r in ph_rows)
        done = sum(1 for r in ph_rows for it in r[3] if it[2] == 'done')
        prog = sum(1 for r in ph_rows for it in r[3] if it[2] in ('in-progress', 'partial'))
        out.append(f'| {ph} | {PHASE_NAMES[ph]} | {tot} | {done} | {prog} | {tot - done - prog} |')
    out.append('')

    for ph in sorted(PHASE_NAMES):
        ph_rows = [r for r in rows if r[0] == ph]
        if not ph_rows:
            continue
        out.append(f'## Phase {ph} — {PHASE_NAMES[ph]}')
        out.append('')
        for _, key, title, items, dstat, dnote in ph_rows:
            if not items:
                out.append(f'### {key} {title}')
                out.append('')
                out.append('_No bullet items; requirements are prose in the spec._')
                out.append('')
                continue
            out.append(f'### {key} {title}')
            out.append('')
            if dstat:
                line = f'Section status: {STATUS_LABEL.get(dstat, dstat)}'
                if dnote:
                    line += f' — {dnote}'
                out.append(line)
                out.append('')
            for iid, text, st, note in items:
                box = 'x' if st == 'done' else ' '
                line = f'- [{box}] `{iid}` {text} — {STATUS_LABEL.get(st, st)}'
                if note:
                    line += f' — {note}'
                out.append(line)
            out.append('')

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'wrote {OUT} : {sum(counts.values())} items, {len(rows)} sections')
    for k in STATUS_LABEL:
        print(f'  {k}: {counts.get(k, 0)}')


if __name__ == '__main__':
    sys.exit(main())
