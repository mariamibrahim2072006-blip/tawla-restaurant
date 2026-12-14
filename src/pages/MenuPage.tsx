import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { Card, Empty, Field, Modal, useToast } from '../components/ui';
import { useStore } from '../store';
import { api } from '../lib/api';
import { money } from '../lib/format';
import type { MenuItem } from '../types';

type RecipeLine = { ingredient_id: number; qty: string; ingredient: string; unit: string; cost_per_unit: string; line_cost: number };
type RecipeItem = { id: number; name: string; price: string; cost: number; margin: number; margin_pct: number | null; version?: number; lines: RecipeLine[] };

export default function MenuPage() {
  const { data, refresh, currency } = useStore();
  const { push } = useToast();
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', price: '', category_id: '', description: '' });
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [recipes, setRecipes] = useState<Record<number, RecipeItem>>({});
  const [recipeFor, setRecipeFor] = useState<RecipeItem | null>(null);
  const [recipeLines, setRecipeLines] = useState<{ ingredient_id: string; qty: string }[]>([]);
  const [allergenList, setAllergenList] = useState<{ id: number; name: string }[]>([]);
  const [itemAllergens, setItemAllergens] = useState<number[]>([]);

  // Allergens are what the kitchen card and the site warn about, so they are edited
  // on the dish itself (s9-10).
  useEffect(() => {
    api<{ allergens: { id: number; name: string }[] }>('/menu/allergens')
      .then((r) => setAllergenList(r.allergens || []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!editing) {
      setItemAllergens([]);
      return;
    }
    api<{ allergen_ids: number[] }>(`/menu/items/${editing.id}/allergens`)
      .then((r) => setItemAllergens(r.allergen_ids || []))
      .catch(() => setItemAllergens([]));
  }, [editing]);

  const loadRecipes = async () => {
    try {
      const res = await api<{ items: RecipeItem[] }>('/menu/recipes');
      const map: Record<number, RecipeItem> = {};
      for (const it of res.items) map[it.id] = it;
      setRecipes(map);
    } catch {}
  };
  useEffect(() => { loadRecipes(); }, []);

  const openRecipe = (id: number) => {
    const r = recipes[id];
    setRecipeFor(r || ({ id, name: '', price: '0', cost: 0, margin: 0, margin_pct: null, lines: [] } as RecipeItem));
    setRecipeLines((r?.lines || []).map((l) => ({ ingredient_id: String(l.ingredient_id), qty: String(Number(l.qty)) })));
  };

  const saveRecipe = async () => {
    if (!recipeFor) return;
    const lines = recipeLines
      .filter((l) => Number(l.ingredient_id) > 0 && Number(l.qty) > 0)
      .map((l) => ({ ingredient_id: Number(l.ingredient_id), qty: Number(l.qty) }));
    try {
      await api(`/menu/items/${recipeFor.id}/recipe`, { method: 'PUT', body: { lines } });
      push('تم حفظ مكونات الصنف');
      setRecipeFor(null);
      await loadRecipes();
    } catch (e: any) {
      push(e.message, 'err');
    }
  };

  const recipeCost = recipeLines.reduce((sum, l) => {
    const ing = (data?.ingredients || []).find((i) => i.id === Number(l.ingredient_id));
    return sum + (Number(l.qty) || 0) * Number(ing?.cost_per_unit || 0);
  }, 0);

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
        await api(`/menu/items/${editing.id}/allergens`, { method: 'PUT', body: { allergen_ids: itemAllergens } });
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
                  <div className="text-left w-32">
                    <div className="font-extrabold num text-[14px]">{money(it.price, currency)}</div>
                    {recipes[it.id] && recipes[it.id].lines.length > 0 && (
                      <div className="text-[10px] text-ink-400 num">
                        تكلفة {money(recipes[it.id].cost, currency)}
                        {recipes[it.id].margin_pct != null && (
                          <span className={Number(recipes[it.id].margin_pct) < 30 ? ' text-rose-600' : ' text-emerald-600'}>
                            {' '}· هامش {recipes[it.id].margin_pct}%
                          </span>
                        )}
                        {recipes[it.id].version ? <span className="text-ink-300">{` · نسخة ${recipes[it.id].version}`}</span> : null}
                      </div>
                    )}
                  </div>
                  <button onClick={() => openRecipe(it.id)} title="المكونات والتكلفة" className="text-[11px] font-bold rounded-lg px-2.5 py-1.5 bg-ink-50 text-ink-500 hover:bg-ink-100">
                    التكلفة
                  </button>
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
        {editing && allergenList.length > 0 && (
          <Field label="الحساسية">
            <div className="flex flex-wrap gap-1.5">
              {allergenList.map((a) => {
                const on = itemAllergens.includes(a.id);
                return (
                  <button key={a.id} type="button"
                    onClick={() => setItemAllergens(on ? itemAllergens.filter((x) => x !== a.id) : [...itemAllergens, a.id])}
                    className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 border ${on ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-ink-50 border-ink-100 text-ink-500'}`}>
                    {a.name}
                  </button>
                );
              })}
            </div>
          </Field>
        )}
        <button className="btn-primary w-full mt-1" onClick={save}>حفظ</button>
      </Modal>

      <Modal open={!!recipeFor} onClose={() => setRecipeFor(null)} title={`مكونات ${items.find((i) => i.id === recipeFor?.id)?.name || ''}`} wide>
        <p className="text-[12px] text-ink-500 mb-3">كل سطر: المادة والكمية المستهلكة في الطبق الواحد. التكلفة تُحسب بسعر الوحدة الحالي في المخزون.</p>
        <div className="space-y-2">
          {recipeLines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-8">
                <select className="field" value={line.ingredient_id}
                  onChange={(e) => setRecipeLines(recipeLines.map((l, i) => (i === idx ? { ...l, ingredient_id: e.target.value } : l)))}>
                  <option value="">اختر المادة</option>
                  {(data?.ingredients || []).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                </select>
              </div>
              <div className="col-span-3">
                <input className="field num" inputMode="decimal" placeholder="الكمية" value={line.qty}
                  onChange={(e) => setRecipeLines(recipeLines.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)))} />
              </div>
              <button className="col-span-1 grid place-items-center h-10 rounded-xl text-ink-400 hover:text-rose-600"
                onClick={() => setRecipeLines(recipeLines.filter((_, i) => i !== idx))}>
                <Icon name="trash" className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
        <button className="btn-ghost mt-2" onClick={() => setRecipeLines([...recipeLines, { ingredient_id: '', qty: '' }])}>
          <Icon name="plus" className="w-4 h-4" /> إضافة مادة
        </button>
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-ink-100 text-[13px]">
          <span className="font-bold text-ink-500">تكلفة الطبق</span>
          <span className="font-extrabold num">{money(recipeCost, currency)}</span>
        </div>
        <button className="btn-primary w-full mt-3" onClick={saveRecipe}>حفظ المكونات</button>
      </Modal>

      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="قسم جديد">
        <Field label="اسم القسم"><input className="field" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="مثال: مشويات" /></Field>
        <button className="btn-primary w-full" onClick={addCategory}>إضافة</button>
      </Modal>
    </div>
  );
}
