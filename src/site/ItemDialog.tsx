import { useMemo, useState } from 'react';
import type { CartLine, Item, ModifierOption } from './types';
import { DIET_LABEL, money } from './types';
import { Icon } from './sections';

export function ItemDialog({ item, currency, onClose, onAdd }: { item: Item; currency: string; onClose: () => void; onAdd: (line: CartLine) => void }) {
  const [variantId, setVariantId] = useState<number | null>(item.variants[0]?.id ?? null);
  const [picked, setPicked] = useState<number[]>([]);
  const [qty, setQty] = useState(1);

  const variant = item.variants.find((v) => v.id === variantId) || null;
  const addons: ModifierOption[] = useMemo(
    () => item.modifier_groups.flatMap((g) => g.options).filter((o) => picked.includes(o.id)),
    [item, picked],
  );
  const unit = item.price + (variant ? variant.price_delta : 0) + addons.reduce((s, a) => s + a.price_delta, 0);
  const missing = item.modifier_groups.filter((g) => g.required && !g.options.some((o) => picked.includes(o.id)));

  const toggle = (group: { id: number; max: number; options: ModifierOption[] }, opt: ModifierOption) => {
    setPicked((prev) => {
      if (prev.includes(opt.id)) return prev.filter((x) => x !== opt.id);
      const mine = group.options.filter((o) => prev.includes(o.id));
      if (group.max > 0 && mine.length >= group.max) return prev;
      return [...prev, opt.id];
    });
  };

  const add = () => {
    if (missing.length) return;
    onAdd({
      key: `${item.id}|${variant ? variant.id : 0}|${[...picked].sort((a, b) => a - b).join(',')}`,
      item,
      qty,
      variant,
      addons,
      unit,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink-950/50 backdrop-blur-sm grid place-items-end sm:place-items-center p-0 sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-lg bg-surface rounded-t-2xl sm:rounded-2xl shadow-pop max-h-[92vh] overflow-auto">
        <div className="sticky top-0 bg-surface/95 backdrop-blur border-b border-ink-100 px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl leading-snug">{item.name}</h2>
            <div className="num text-[13px] font-extrabold text-ember-600 mt-0.5">{money(unit, currency)}</div>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-9 h-9 rounded-xl bg-ink-50 text-ink-500 grid place-items-center shrink-0"><Icon name="close" /></button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {item.description && <p className="text-[13px] text-ink-600 leading-relaxed">{item.description}</p>}

          <div className="flex flex-wrap gap-1">
            {item.dietary_tags.map((t) => <span key={t} className="chip bg-ink-50 text-ink-500">{DIET_LABEL[t] || t}</span>)}
            {item.allergens.map((a) => <span key={a} className="chip bg-rose-50 text-rose-600">فيه {a}</span>)}
            {item.prep_minutes ? <span className="chip bg-ink-50 text-ink-400">{item.prep_minutes} دقيقة</span> : null}
          </div>

          {item.variants.length > 0 && (
            <div>
              <div className="label">الحجم</div>
              <div className="grid grid-cols-2 gap-2">
                {item.variants.map((v) => (
                  <button key={v.id} onClick={() => setVariantId(v.id)}
                    className={`rounded-xl border-2 px-3 py-2.5 text-[13px] font-bold flex items-center justify-between ${variantId === v.id ? 'border-ember-500 bg-ember-50 text-ember-700' : 'border-ink-100 text-ink-600'}`}>
                    <span>{v.name}</span>
                    <span className="num text-[12px]">{v.price_delta === 0 ? '—' : `${v.price_delta > 0 ? '+' : ''}${money(v.price_delta, currency)}`}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {item.modifier_groups.map((g) => (
            <div key={g.id}>
              <div className="label flex items-center gap-2">
                {g.name}
                {g.required && <span className="chip bg-gold-100 text-gold-600">مطلوب</span>}
                <span className="text-[11px] text-ink-400">{g.max > 1 ? `اختار لحد ${g.max}` : 'اختار واحد'}</span>
              </div>
              <div className="grid gap-1.5">
                {g.options.map((o) => {
                  const on = picked.includes(o.id);
                  return (
                    <button key={o.id} onClick={() => toggle(g, o)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-[13px] ${on ? 'border-gold-400 bg-gold-100/50 text-ink-800' : 'border-ink-100 text-ink-600'}`}>
                      <span className="flex items-center gap-2">
                        <span className={`w-4 h-4 rounded-full border-2 grid place-items-center ${on ? 'border-gold-500 bg-gold-500 text-white' : 'border-ink-200'}`}>{on && <span className="w-1.5 h-1.5 rounded-full bg-white" />}</span>
                        {o.name}
                      </span>
                      <span className="num text-[12px]">{o.price_delta === 0 ? 'مجاناً' : `+ ${money(o.price_delta, currency)}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {(item.ingredients || item.calories) && (
            <div className="rounded-xl bg-ink-50 p-3">
              {item.ingredients && <div className="text-[12px] text-ink-500 leading-relaxed"><b className="text-ink-700">المكونات:</b> {item.ingredients}</div>}
              {item.calories ? (
                <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                  {[['سعرات', item.calories], ['بروتين', item.protein], ['كارب', item.carbs], ['دهون', item.fat]].map(([k, v]) => (
                    <div key={String(k)} className="rounded-lg bg-surface border border-ink-100 py-1.5">
                      <div className="num text-[13px] font-extrabold text-ink-800">{v ?? '—'}</div>
                      <div className="text-[10px] text-ink-400">{k}</div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-surface border-t border-ink-100 px-5 py-4 flex items-center gap-3">
          <div className="flex items-center gap-2">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-9 h-9 rounded-lg bg-ink-50 text-ink-700 font-extrabold">−</button>
            <span className="num font-extrabold w-6 text-center">{qty}</span>
            <button onClick={() => setQty((q) => Math.min(20, q + 1))} className="w-9 h-9 rounded-lg bg-ember-500 text-white font-extrabold">+</button>
          </div>
          <button onClick={add} disabled={missing.length > 0} className="btn-primary flex-1 py-3">
            {missing.length ? `اختار ${missing[0].name}` : `أضف للسلة · ${money(unit * qty, currency)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
