import { useState } from 'react';
import Icon from '../components/Icon';
import { Card, Field, Modal, SectionTitle, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { ROLES, ROLE_LABEL } from '../lib/format';

export default function StaffPage() {
  const { data, refresh } = useStore();
  const { push } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', pin: '', role: 'cashier' });
  const [edit, setEdit] = useState<{ id: number; name: string; pin: string; role: string } | null>(null);
  const [s, setS] = useState<Record<string, string>>({ ...(data?.settings || {}) });

  const staff = data?.staff || [];

  const add = async () => {
    try {
      await api('/staff', { method: 'POST', body: form });
      push('تمت إضافة الموظف');
      setAddOpen(false);
      setForm({ name: '', pin: '', role: 'cashier' });
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    try {
      await api(`/staff/${edit.id}`, { method: 'PATCH', body: { name: edit.name, pin: edit.pin || undefined, role: edit.role } });
      push('تم تحديث بيانات الموظف');
      setEdit(null);
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const toggle = async (id: number, active: boolean) => {
    try {
      await api(`/staff/${id}`, { method: 'PATCH', body: { active: !active } });
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const saveSettings = async () => {
    try {
      await api('/settings', { method: 'PATCH', body: s });
      push('تم حفظ الإعدادات');
      refresh();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <Card className="p-5">
        <SectionTitle title="الموظفين" sub="كل موظف له رمز دخول خاص"
          action={<button className="btn-primary py-2" onClick={() => setAddOpen(true)}><Icon name="plus" className="w-4 h-4" /> إضافة</button>} />
        <div className="divide-y divide-ink-50">
          {staff.map((st) => (
            <div key={st.id} className="py-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-ember-500 text-white grid place-items-center font-extrabold">{st.name.slice(0, 1)}</div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[14px]">{st.name}</div>
                <div className="text-[11px] text-ink-400">{ROLE_LABEL[st.role] || st.role} {st.active ? '' : '· موقوف'}</div>
              </div>
              <button onClick={() => setEdit({ id: st.id, name: st.name, pin: '', role: st.role })} className="p-2 rounded-lg text-ink-400 hover:bg-ink-50"><Icon name="edit" className="w-4 h-4" /></button>
              <button onClick={() => toggle(st.id, st.active)} className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 ${st.active ? 'bg-ink-50 text-ink-500' : 'bg-emerald-50 text-emerald-700'}`}>
                {st.active ? 'إيقاف' : 'تفعيل'}
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle title="إعدادات المطعم" sub="الاسم والنسب المطبقة على الفواتير" />
        <Field label="اسم المطعم"><input className="field" value={s.restaurant_name || ''} onChange={(e) => setS({ ...s, restaurant_name: e.target.value })} /></Field>
        <Field label="وصف مختصر"><input className="field" value={s.tagline || ''} onChange={(e) => setS({ ...s, tagline: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="نسبة الخدمة %"><input className="field num" value={s.service_rate || ''} onChange={(e) => setS({ ...s, service_rate: e.target.value })} /></Field>
          <Field label="نسبة الضريبة %"><input className="field num" value={s.tax_rate || ''} onChange={(e) => setS({ ...s, tax_rate: e.target.value })} /></Field>
        </div>
        <Field label="الهاتف"><input className="field num" value={s.phone || ''} onChange={(e) => setS({ ...s, phone: e.target.value })} /></Field>
        <Field label="العنوان"><input className="field" value={s.address || ''} onChange={(e) => setS({ ...s, address: e.target.value })} /></Field>
        <button className="btn-dark w-full mt-1" onClick={saveSettings}>حفظ الإعدادات</button>
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="موظف جديد">
        <Field label="الاسم"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="رمز الدخول (٤ أرقام)"><input className="field num" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} inputMode="numeric" /></Field>
        <Field label="الصلاحية">
          <select className="field" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </Field>
        <button className="btn-primary w-full" onClick={add}>إضافة</button>
      </Modal>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="تعديل موظف">
        {edit && (
          <>
            <Field label="الاسم"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="رمز جديد (اتركه فارغاً للإبقاء على القديم)"><input className="field num" value={edit.pin} onChange={(e) => setEdit({ ...edit, pin: e.target.value })} /></Field>
            <Field label="الصلاحية">
              <select className="field" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </Field>
            <button className="btn-primary w-full" onClick={saveEdit}>حفظ</button>
          </>
        )}
      </Modal>
    </div>
  );
}
