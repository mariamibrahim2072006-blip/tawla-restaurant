import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, SectionTitle, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import type { DiningTable } from '../types';

export default function Tables({ onOpenTable }: { onOpenTable: (id: number) => void }) {
  const { refresh } = useStore();
  const { push } = useToast();
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [zone, setZone] = useState('الصالة');
  const [seats, setSeats] = useState('4');

  const load = async () => {
    try {
      const res = await api<{ tables: DiningTable[] }>('/tables');
      setTables(res.tables);
    } catch (e: any) {
      push(e.message, 'err');
    }
  };
  useEffect(() => { load(); }, []);

  const zones = Array.from(new Set(tables.map((t) => t.zone)));
  const free = tables.filter((t) => t.status === 'free').length;

  const addTable = async () => {
    try {
      await api('/tables', { method: 'POST', body: { label, zone, seats: Number(seats) || 4 } });
      push('تمت إضافة الطاولة');
      setAddOpen(false);
      setLabel('');
      load();
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">إجمالي الطاولات</div><div className="text-2xl font-extrabold num mt-1">{tables.length}</div></Card>
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">متاحة</div><div className="text-2xl font-extrabold num mt-1 text-emerald-600">{free}</div></Card>
        <Card className="p-4"><div className="text-xs font-semibold text-ink-400">مشغولة</div><div className="text-2xl font-extrabold num mt-1 text-ember-600">{tables.length - free}</div></Card>
        <Card className="p-4 flex items-center justify-center">
          <button className="btn-dark w-full" onClick={() => setAddOpen(true)}><Icon name="plus" className="w-4 h-4" /> طاولة جديدة</button>
        </Card>
      </div>

      {zones.map((z) => (
        <div key={z}>
          <SectionTitle title={z} sub={`${tables.filter((t) => t.zone === z).length} طاولة`} />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {tables.filter((t) => t.zone === z).map((t) => {
              const busy = t.status === 'occupied';
              return (
                <button key={t.id} onClick={() => !busy && onOpenTable(t.id)}
                  className={`text-right rounded-2xl p-4 border transition ${busy ? 'bg-ember-500 text-white border-ember-500' : 'bg-surface border-ink-100 hover:border-ember-300 hover:shadow-pop'} shadow-card`}>
                  <div className="flex items-start justify-between">
                    <div className={`grid place-items-center w-9 h-9 rounded-xl ${busy ? 'bg-surface/10 text-white' : 'bg-ember-50 text-ember-600'}`}>
                      <Icon name="tables" className="w-4 h-4" />
                    </div>
                    <span className={`chip ${busy ? 'bg-surface/10 text-white/80' : 'bg-emerald-50 text-emerald-700'}`}>{busy ? 'مشغولة' : 'متاحة'}</span>
                  </div>
                  <div className={`mt-3 font-extrabold ${busy ? 'text-white' : 'text-ink-900'}`}>{t.label}</div>
                  <div className={`text-[11px] mt-0.5 ${busy ? 'text-white/50' : 'text-ink-400'}`}>{t.seats} أفراد</div>
                  {busy && t.order_code && (
                    <div className="mt-2 text-[11px] font-bold num rounded-lg bg-surface/10 px-2 py-1 inline-block">{t.order_code}</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {!tables.length && <Card><Empty text="لا توجد طاولات بعد" icon="tables" /></Card>}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة طاولة">
        <Field label="اسم الطاولة"><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="طاولة 13" /></Field>
        <Field label="المنطقة">
          <select className="field" value={zone} onChange={(e) => setZone(e.target.value)}>
            <option>الصالة</option><option>التراس</option><option>الحديقة</option><option>الدور الثاني</option>
          </select>
        </Field>
        <Field label="عدد الأفراد"><input className="field num" value={seats} onChange={(e) => setSeats(e.target.value)} inputMode="numeric" /></Field>
        <button className="btn-primary w-full mt-2" onClick={addTable}>إضافة</button>
      </Modal>
    </div>
  );
}
