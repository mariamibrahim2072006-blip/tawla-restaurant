import { useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money } from '../lib/format';
import type { MenuItem } from '../types';

export default function MenuPage() {
  const { data, refresh, currency } = useStore();
  const { push } = useToast();
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', price: '', category_id: '', description: '' });
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');

  const items = data?.items || [];
  const cats = data?.categories || [];

  const grouped = useMemo(() => {
    return cats.map((c) => ({ cat: c, list: items.filter((i) => i.category_id === c.id) }));
  }, [cats, items]);

  const openCreate = () => {
    setForm({ name: '', price: '', category_id: String(cats[0]?.id || ''), description: '' });
    setCreating(true);
  };
  const openEdit = (it: MenuItem) => {
    setForm({ name: it.name, price: String(it.price), category_id: String(it.category_id || ''), description: it.description || '' });
    setEditing(it);
  };

  const save = async () => {
    const body = { name: form.name, price: Number(form.price) || 0, category_id: Number(form.category_id) || null, description: form.description };
    try {
      if (editing) {
        await api(`/menu/items/${editing.id}`, { method: 'PATCH', body });
        push('تم تحديث الصنف');
      } else {
        await api('/menu/items', { method: 'POST', body });
        push('تمت إضافة الصنف');
      }
      setEditing(null);
      setCreating(false);
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const toggle = async (it: MenuItem) => {
    try {
      await api(`/menu/items/${it.id}`, { method: 'PATCH', body: { active: !it.active } });
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const addCategory = async () => {
    try {
      await api('/menu/categories', { method: 'POST', body: { name: catName } });
      push('تمت إضافة القسم');
      setCatOpen(false);
      setCatName('');
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="rounded-xl bg-surface border border-ink-100 px-4 py-2.5 text-[13px] font-bold text-ink-600">
          {items.length} صنف · {cats.length} أقسام
        </div>
        <div className="flex-1" />
        <button className="btn-outline" onClick={() => setCatOpen(true)}><Icon name="plus" className="w-4 h-4" /> قسم جديد</button>
        <button className="btn-primary" onClick={openCreate}><Icon name="plus" className="w-4 h-4" /> صنف جديد</button>
      </div>

      {grouped.map(({ cat, list }) => (
        <Card key={cat.id} className="overflow-hidden">
          <div className="px-4 py-3 border-b border-ink-100 flex items-center justify-between bg-ink-50/50">
            <h3 className="font-extrabold text-[15px]">{cat.name}</h3>
            <span className="text-[11px] text-ink-400">{list.length} صنف</span>
          </div>
          {list.length === 0 ? (
            <Empty text="لا أصناف في هذا القسم" icon="menu" />
          ) : (
            <div className="divide-y divide-ink-50">
              {list.map((it) => (
                <div key={it.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`font-bold text-[14px] ${it.active ? '' : 'text-ink-300 line-through'}`}>{it.name}</span>
                      {!it.active && <span className="chip bg-ink-100 text-ink-400">متوقف</span>}
                    </div>
                    <div className="text-[11px] text-ink-400 truncate">{it.description || '—'}</div>
                  </div>
                  <div className="font-extrabold num text-[14px] w-24 text-left">{money(it.price, currency)}</div>
                  <button onClick={() => toggle(it)} className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 ${it.active ? 'bg-ink-50 text-ink-500 hover:bg-ink-100' : 'bg-emerald-50 text-emerald-700'}`}>
                    {it.active ? 'إيقاف' : 'تفعيل'}
                  </button>
                  <button onClick={() => openEdit(it)} className="p-2 rounded-lg text-ink-400 hover:bg-ink-50 hover:text-ink-900"><Icon name="edit" className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}

      <Modal open={creating || !!editing} onClose={() => { setCreating(false); setEditing(null); }} title={editing ? 'تعديل صنف' : 'صنف جديد'}>
        <Field label="اسم الصنف"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="السعر"><input className="field num" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
        <Field label="القسم">
          <select className="field" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="الوصف"><textarea className="field" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <button className="btn-primary w-full mt-1" onClick={save}>حفظ</button>
      </Modal>

      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="قسم جديد">
        <Field label="اسم القسم"><input className="field" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="مثال: مشويات" /></Field>
        <button className="btn-primary w-full" onClick={addCategory}>إضافة</button>
      </Modal>
    </div>
  );
}
