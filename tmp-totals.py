import io,json,re,collections
led=json.load(open('docs/ledger-status.json',encoding='utf-8'))
txt=io.open('docs/PHASES.md',encoding='utf-8').read()
EMO={'✅':'done','🟡':'partial','🔧':'in-progress','⏸':'deferred','⬜':'not-started'}
phase=None;rows=[]
for l in txt.split('\n'):
    m=re.match(r'^## Phase (\d+)',l)
    if m: phase=int(m.group(1)); continue
    if not l.startswith('- ['): continue
    iid=re.search(r'`(s\d+-\w+)`',l)
    doc=next((v for k,v in EMO.items() if k in l),'not-started')
    st=doc
    if iid and isinstance(led.get(iid.group(1)),dict): st=led[iid.group(1)]['status']
    rows.append((phase,st))
tot=collections.Counter(s for p,s in rows)
per=collections.defaultdict(collections.Counter)
for p,s in rows: per[p][s]+=1
names={1:'Architecture, database design, design system',2:'Auth, users, roles, permissions, organizations, branches',
3:'Public website, menu, products, customer portal, cart',4:'Ordering, checkout, payments, order tracking',
5:'Reservations, tables, POS, waiter app',6:'Kitchen display and real-time',7:'Inventory, recipes, suppliers, procurement',
8:'Employees, HR, attendance, shifts, payroll',9:'Finance, accounting, expenses, reports',10:'Delivery, CRM, marketing, coupons, loyalty',
11:'AI analytics, multi-branch, super admin',12:'Security audit, testing, optimization, docs, deployment'}
t_tot=("| Status | Items |\n| --- | --- |\n"
 f"| ✅ done and working | {tot['done']} |\n| 🟡 partially working | {tot['partial']} |\n"
 f"| 🔧 in progress | {tot['in-progress']} |\n| ⏸ deferred | {tot['deferred']} |\n"
 f"| ⬜ not started | {tot['not-started']} |\n| **all** | **{len(rows)}** |\n")
t_ph="| Phase | Scope | Items | Done | In progress | Not started |\n| --- | --- | --- | --- | --- | --- |"
for p in sorted(per):
    c=per[p]; n=sum(c.values())
    t_ph+=f"\n| {p} | {names[p]} | {n} | {c['done']} | {c['partial']+c['in-progress']} | {c['not-started']} |"
t_ph+="\n"
s=re.sub(r'\| Status \| Items \|\n\| --- \| --- \|\n(?:\|[^\n]*\n)+', t_tot, txt, count=1)
s=re.sub(r'\| Phase \| Scope \| Items \| Done \| In progress \| Not started \|\n\| --- \| --- \| --- \| --- \| --- \| --- \|\n(?:\|[^\n]*\n)+', t_ph, s, count=1)
io.open('docs/PHASES.md','w',encoding='utf-8').write(s)
print(t_tot)
print(t_ph)
