import type { Article, SiteContent } from './types';
import { KIND_LABEL } from './types';
import { Icon } from './sections';

export function ArticleView({ article, content }: { article: Article; content: SiteContent }) {
  const date = new Date(article.published_at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  const paragraphs = (article.body || '').split('\n').map((p) => p.trim()).filter(Boolean);
  return (
    <article className="pb-16">
      <div className="relative h-[46vh] min-h-[320px] overflow-hidden">
        {article.image_url && <img src={article.image_url} alt={article.title} className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#160b0e] via-[#160b0e]/70 to-[#160b0e]/20" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-3xl px-4 sm:px-6 pb-8">
          <a href="/site#journal" className="inline-flex items-center gap-1.5 text-[12px] font-bold text-gold-300 hover:text-white">
            <Icon name="arrow" className="w-3.5 h-3.5 rotate-180" /> رجوع للمدونة
          </a>
          <div className="mt-3 flex items-center gap-2 text-[11px] text-white/60">
            <span className="chip bg-gold-400 text-ember-900">{KIND_LABEL[article.kind] || article.kind}</span>
            <span className="num">{date}</span>
          </div>
          <h1 className="mt-3 text-white text-3xl sm:text-5xl leading-[1.3]">{article.title}</h1>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        {article.excerpt && <p className="mt-8 text-lg text-ink-600 leading-relaxed font-semibold">{article.excerpt}</p>}
        <div className="mt-5 space-y-4 text-[15px] leading-[1.95] text-ink-600">
          {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </div>
        <div className="mt-10 rounded-2xl bg-ember-500 text-white p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div>
            <div className="text-lg">جرّبها بنفسك</div>
            <div className="text-[13px] text-white/80 mt-1">{content.restaurant_name} — {content.hours}</div>
          </div>
          <a href="/site#menu" className="btn-gold shrink-0">اطلب من المنيو</a>
        </div>
      </div>
    </article>
  );
}
