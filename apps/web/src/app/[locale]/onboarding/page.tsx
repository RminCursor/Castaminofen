'use client';
import { use, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { authenticatedRequest as api } from '@/lib/auth-api';
import { useAuthStore } from '@/lib/auth-store';
import '../cosmic.css';

type State = { completed: boolean; step: number; interests: string[]; minimum: number; categories: { id: string; name: string }[] };
type Pod = { id: string; slug: string; title: string; author: string | null; shortDescription: string | null; coverImageUrl: string | null; following: boolean };
const words = {
  en: { heads: ['Let’s get to know you', 'Build your audio universe', 'Your universe is taking shape', 'Welcome to your audio galaxy', 'Your journey begins now'], birth: 'Date of birth', phone: 'Mobile number with country code', count: 'selected, minimum', go: 'Continue', skip: 'Skip for now', explore: 'Explore my universe', enter: 'Enter Castaminofen', follow: 'Follow', unfollow: 'Unfollow', open: 'Open podcast', close: 'Close', empty: 'No podcasts match your interests yet.', load: 'Loading…', fail: 'Something went wrong. Check your details and try again.' },
  fa: { heads: ['بیایید بیشتر با هم آشنا شویم', 'جهان شنیداری خودت را بساز', 'کهکشان شنیداری تو در حال شکل‌گیری است', 'به کهکشان شنیداری خودت خوش آمدی', 'سفر شنیداری تو از اینجا آغاز می‌شود'], birth: 'تاریخ تولد', phone: 'شماره موبایل با کد کشور', count: 'انتخاب شده، حداقل', go: 'ادامه', skip: 'فعلاً رد می‌کنم', explore: 'کهکشانم را ببینم', enter: 'ورود به کست‌آمینوفن', follow: 'دنبال کردن', unfollow: 'لغو دنبال کردن', open: 'باز کردن پادکست', close: 'بستن', empty: 'هنوز پادکستی مطابق علاقه‌هایت نیست.', load: 'در حال بارگذاری…', fail: 'مشکلی پیش آمد. اطلاعات را بررسی و دوباره تلاش کن.' }
};

export default function Onboarding({ params }: { params: Promise<{ locale: string }> }) {
  const locale = use(params).locale === 'fa' ? 'fa' : 'en';
  const t = words[locale];
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const ready = useAuthStore((s) => s.initialized);
  const [data, setData] = useState<State>();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [pods, setPods] = useState<Pod[]>([]);
  const [open, setOpen] = useState<Pod>();
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const zoom = (f: number) => setView((v) => ({ ...v, z: Math.min(2.5, Math.max(0.4, v.z * f)) }));
  const run = async (job: () => Promise<void>) => { setBusy(true); setError(false); try { await job(); } catch { setError(true); } setBusy(false); };

  useEffect(() => {
    if (!ready) return;
    if (!user) { router.replace(`/${locale}/login`); return; }
    run(async () => {
      const s = await api<State>('/onboarding');
      if (s.completed) { router.replace(`/${locale}`); return; }
      if (s.step === 2) setPods(await api<Pod[]>('/onboarding/recommendations'));
      setData(s); setStep(s.step); setPicked(s.interests);
    });
  }, [ready, user, locale, router]);

  const profile = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(async () => { await api('/onboarding', { method: 'PATCH', body: JSON.stringify({ dateOfBirth: f.get('birth'), phoneNumber: String(f.get('phone')).replace(/[\s-]/g, '') }) }); setStep(1); });
  };
  const interests = () => run(async () => {
    await api('/onboarding', { method: 'PATCH', body: JSON.stringify({ categoryIds: picked }) });
    setPods(await api<Pod[]>('/onboarding/recommendations')); setStep(2);
  });
  const follow = (p: Pod) => run(async () => {
    await api(`/listener/podcasts/${p.id}/subscribe`, { method: p.following ? 'DELETE' : 'POST' });
    const next = { ...p, following: !p.following };
    setPods((all) => all.map((x) => (x.id === p.id ? next : x)));
    setOpen((o) => (o?.id === p.id ? next : o));
  });
  const art = (p: Pod) => (p.coverImageUrl ? <img src={p.coverImageUrl} alt="" /> : <b>{p.title.slice(0, 1)}</b>);
  const followButton = (p: Pod) => <button type="button" aria-pressed={p.following} disabled={busy} onClick={() => follow(p)}>{p.following ? t.unfollow : t.follow}</button>;

  return (
    <main className="cosmos" dir={locale === 'fa' ? 'rtl' : 'ltr'}>
      <img src="/brand/logo.png" alt="Castaminofen" height={44} />
      <ol className="steps" aria-label={`${Math.min(step + 1, 4)} / 4`}>{[0, 1, 2, 3].map((i) => <li key={i} className={i <= step ? 'done' : ''} />)}</ol>
      {error && <p role="alert">{t.fail}</p>}
      {!data ? <p role="status">{!error && t.load}</p> : <>
        <h1>{t.heads[step]}</h1>
        {step === 0 && <form className="glass" onSubmit={profile}>
          <label>{t.birth}<input name="birth" type="date" required autoComplete="bday" /></label>
          <label>{t.phone}<input name="phone" type="tel" dir="ltr" required autoComplete="tel" placeholder="+989121234567" /></label>
          <button className="primary" disabled={busy}>{t.go}</button>
        </form>}
        {step === 1 && <section className="glass">
          <div className="tiles">{data.categories.map((c) => { const on = picked.includes(c.id); return <button key={c.id} type="button" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((i) => i !== c.id) : [...picked, c.id])}>{on ? '✓ ' : '✦ '}{c.name}</button>; })}</div>
          <p aria-live="polite">{picked.length} {t.count} {data.minimum}</p>
          <button className="primary" disabled={busy || picked.length < data.minimum} onClick={interests}>{t.go}</button>
        </section>}
        {step === 2 && <section className="glass">
          {!pods.length && <p>{t.empty}</p>}
          {pods.map((p) => <div className="row" key={p.id}>{art(p)}<span><b>{p.title}</b><br />{p.author}<br /><small>{p.shortDescription}</small></span>{followButton(p)}</div>)}
          <button className="primary" onClick={() => setStep(3)}>{t.explore}</button>
          <button onClick={() => setStep(3)}>{t.skip}</button>
        </section>}
        {step === 3 && <>
          <div className="sky" onWheel={(e) => zoom(e.deltaY < 0 ? 1.1 : 0.9)}
            onPointerDown={(e) => points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })}
            onPointerUp={(e) => points.current.delete(e.pointerId)} onPointerCancel={(e) => points.current.delete(e.pointerId)} onPointerLeave={(e) => points.current.delete(e.pointerId)}
            onPointerMove={(e) => {
              const last = points.current.get(e.pointerId);
              if (!last) return;
              const other = [...points.current].find(([id]) => id !== e.pointerId)?.[1];
              if (other) zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / (Math.hypot(last.x - other.x, last.y - other.y) || 1));
              else setView((v) => ({ ...v, x: v.x + e.clientX - last.x, y: v.y + e.clientY - last.y }));
              points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}>
            <div className="plane" style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.z})` }}>
              {pods.map((p, i) => { const r = 70 * Math.sqrt(i), a = i * 2.4, size = 96 - i * 2.5; return <button key={p.id} type="button" className="planet" aria-label={p.title} onClick={() => setOpen(p)} style={{ left: r * Math.cos(a), top: r * Math.sin(a) * 0.75, width: size, height: size, animationDelay: `-${i}s` }}>{art(p)}</button>; })}
            </div>
            {!pods.length && <p>{t.empty}</p>}
          </div>
          <div className="row"><button aria-label="Zoom in" onClick={() => zoom(1.2)}>+</button><button aria-label="Zoom out" onClick={() => zoom(0.8)}>−</button><button className="primary" onClick={() => setStep(4)}>{t.go}</button></div>
          {open && <aside className="glass" aria-live="polite">
            <div className="row">{art(open)}<span><b>{open.title}</b><br />{open.author}</span><button onClick={() => setOpen(undefined)}>{t.close}</button></div>
            <p>{open.shortDescription}</p>
            <div className="row">{followButton(open)}<a href={`/${locale}/podcasts/${open.slug}`} target="_blank">{t.open}</a></div>
          </aside>}
        </>}
        {step === 4 && <button className="primary" disabled={busy} onClick={() => run(async () => { await api('/onboarding/complete', { method: 'POST' }); router.replace(`/${locale}`); })}>{t.enter}</button>}
      </>}
    </main>
  );
}
