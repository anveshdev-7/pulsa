import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Droplet, Footprints, HeartPulse, Moon, Scale, Smile } from 'lucide-react';
import { supabase } from '../supabase';
import { METRICS, lastDays, summarise, type Entry, type Kind } from '../health';
import type { Tab } from '../App';
import Logo from './Logo';

const ICONS = { water: Droplet, sleep: Moon, steps: Footprints, weight: Scale, heart: HeartPulse, mood: Smile };

export default function Dashboard({ uid, go, ask }: { uid: string; go: (t: Tab) => void; ask: () => void }) {
  const [name, setName] = useState('');
  const [rows, setRows] = useState<Entry[]>([]);
  const [next, setNext] = useState<{ title: string; next_at: string } | null>(null);
  const [kind, setKind] = useState<Kind>('water');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const days = lastDays(7);

  const load = useCallback(async () => {
    const since = new Date(); since.setDate(since.getDate() - 6); since.setHours(0, 0, 0, 0);
    const [p, m, r] = await Promise.all([
      supabase.from('profiles').select('display_name').maybeSingle(),
      supabase.from('health_entries').select('id,kind,value,recorded_at').gte('recorded_at', since.toISOString()).order('recorded_at'),
      supabase.from('reminders').select('title,next_at').eq('active', true).order('next_at').limit(1)]);
    setName(p.data?.display_name ?? ''); setRows(m.data ?? []); setNext(r.data?.[0] ?? null);
    if (m.error) setNote("Couldn't load your health data.");
  }, []);
  useEffect(() => { load(); }, [load]);

  const metric = METRICS[kind];
  const add = async (n: number) => {
    if (!(n >= metric.min && n <= metric.max)) return setNote(`Enter a value from ${metric.min} to ${metric.max}.`);
    setBusy(true); setNote('');
    const { error } = await supabase.from('health_entries').insert({ user_id: uid, kind, value: n });
    setBusy(false);
    if (error) return setNote("Couldn't save. Try again.");
    setValue(''); load();
  };
  const undo = async () => {
    const last = rows.filter((r) => r.kind === kind).pop();
    if (!last) return;
    const { error } = await supabase.from('health_entries').delete().eq('id', last.id);
    if (error) setNote("Couldn't remove it. Try again."); else load();
  };
  const trend = days.map((d) => summarise(kind, rows, d));
  const top = Math.max(...trend.map((v) => v ?? 0), 1);

  return (
    <main className="page">
      <header className="flex items-center gap-3">
        <div className="mr-auto"><h1 className="title">Hello{name && `, ${name}`}</h1><p className="text-sm text-slate-500">Health, made clearer.</p></div>
        <span className="icon-btn"><Logo size={26} /></span>
      </header>

      <button onClick={ask} className="flex w-full items-center gap-3 rounded-3xl bg-ink p-5 text-left text-white dark:ring-1 dark:ring-white/10">
        <span className="mr-auto"><span className="block text-lg font-semibold">Ask Pulsa</span><span className="text-sm text-white/70">Understand health and wellness with AI.</span></span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink"><ArrowRight size={20} /></span>
      </button>

      <button onClick={() => go('reminders')} className="card block w-full text-left">
        <span className="text-sm text-slate-500">Next reminder</span>
        <span className="block font-semibold">{next ? `${next.title} · ${new Date(next.next_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'None yet. Tap to add one.'}</span>
      </button>

      <h2 className="text-lg font-semibold">Today</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {(Object.keys(METRICS) as Kind[]).map((k) => {
          const Icon = ICONS[k], v = summarise(k, rows, days[6]);
          return <button key={k} aria-pressed={k === kind} onClick={() => { setKind(k); setValue(''); setNote(''); }}
            className={`card text-left ${k === kind ? '!bg-ink text-white dark:!bg-white dark:text-ink' : ''}`}>
            <Icon size={20} /><span className="mt-3 block text-2xl font-semibold">{v ?? '–'}</span>
            <span className="text-sm opacity-60">{METRICS[k].label} ({METRICS[k].unit})</span>
          </button>;
        })}
      </div>

      <section className="card space-y-3">
        <h2 className="font-semibold">{metric.label}, last 7 days</h2>
        <div className="flex h-28 items-end gap-2" role="img" aria-label={trend.map((v, i) => `${days[i].toLocaleDateString([], { weekday: 'long' })}: ${v ?? 'no entry'}`).join(', ')}>
          {trend.map((v, i) => <div key={i} className="flex h-full flex-1 flex-col items-center gap-1 text-[10px] text-slate-500">
            <span className="h-4">{v ?? ''}</span>
            <div className="flex w-full flex-1 items-end justify-center"><div className="w-full max-w-8 rounded-t-lg bg-ink dark:bg-white" style={{ height: v ? `${Math.max(6, (v / top) * 100)}%` : 4, opacity: v ? 1 : 0.15 }} /></div>
            <span>{days[i].toLocaleDateString([], { weekday: 'narrow' })}</span>
          </div>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(Number(value)); }}>
          <input className="field !bg-mist dark:!bg-black/20" type="number" inputMode="decimal" step="any" aria-label={`${metric.label} in ${metric.unit}`} placeholder={`${metric.label} (${metric.unit})`} value={value} onChange={(e) => setValue(e.target.value)} />
          <button className="btn" disabled={busy || !value}>Log</button>
        </form>
        <div className="flex gap-4 text-sm">
          {kind === 'water' && <button disabled={busy} onClick={() => add(1)} className="font-medium">+1 glass</button>}
          <button onClick={undo} className="text-slate-500">Remove last entry</button>
        </div>
        {note && <p role="status" className="text-sm text-red-600">{note}</p>}
      </section>
      <p className="text-center text-xs text-slate-500">Pulsa records what you enter. It does not diagnose or interpret your readings.</p>
    </main>
  );
}
