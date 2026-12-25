import { useCallback, useEffect, useState } from 'react';
import { BellRing, CalendarDays, Droplet, Pill, Trash2 } from 'lucide-react';
import { supabase } from '../supabase';
import { enablePush } from '../push';
import { nextRun } from '../schedule';

type Reminder = { id: string; title: string; kind: string; repeat: string; next_at: string; active: boolean };
const KINDS = { medicine: ['Medicine', Pill], water: ['Water', Droplet], appointment: ['Appointment', CalendarDays], other: ['Other', BellRing] } as const;
const REPEATS = { once: 'Once', hourly: 'Every 2 hours', daily: 'Daily', weekly: 'Weekly' } as const;

export default function Reminders({ uid }: { uid: string }) {
  const [items, setItems] = useState<Reminder[]>([]);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<keyof typeof KINDS>('medicine');
  const [repeat, setRepeat] = useState<keyof typeof REPEATS>('daily');
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('Loading…');
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('reminders').select('id,title,kind,repeat,next_at,active').order('next_at');
    setItems(data ?? []); setNote(error ? "Couldn't load reminders." : '');
  }, []);
  useEffect(() => { load(); }, [load]);
  const run = async (job: () => PromiseLike<{ error: unknown }>) => {
    const { error } = await job();
    if (error) setNote("Couldn't save. Try again."); else await load();
  };
  const add = async () => {
    const at = new Date(when);
    if (!title.trim() || Number.isNaN(at.getTime())) return setNote('Add a title and a time.');
    if (repeat === 'once' && at.getTime() < Date.now()) return setNote('Choose a time in the future.');
    const { error } = await supabase.from('reminders').insert({ user_id: uid, title: title.trim(), kind, repeat, next_at: at.toISOString() });
    if (error) return setNote("Couldn't save. Try again.");
    setTitle(''); setWhen(''); await load();
  };
  const done = (r: Reminder) => run(() => {
    const next = nextRun(r.next_at, r.repeat);
    return supabase.from('reminders').update(next ? { next_at: next } : { active: false }).eq('id', r.id);
  });

  return (
    <main className="page">
      <h1 className="title">Smart reminders</h1>
      <button className="chip" onClick={() => enablePush().then(() => setNote('Notifications are on.'), (e) => setNote(e.message))}>Turn on notifications</button>
      <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="flex gap-2 overflow-x-auto">
          {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => <button type="button" key={k} onClick={() => { setKind(k); if (k === 'water') setRepeat('hourly'); }} className={`shrink-0 rounded-full px-4 py-2 text-sm ${k === kind ? 'bg-ink text-white dark:bg-white dark:text-ink' : 'bg-mist dark:bg-black/20'}`}>{KINDS[k][0]}</button>)}
        </div>
        <input className="field" aria-label="Title" placeholder="What should Pulsa remind you about?" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="field" aria-label="Date and time" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <select className="field" aria-label="Repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as keyof typeof REPEATS)}>
          {Object.entries(REPEATS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn w-full">Add reminder</button>
      </form>
      {note && <p role="status" className="text-sm">{note}</p>}
      {!note && !items.length && <p className="text-center text-slate-500">No reminders yet.</p>}
      {items.map((r) => {
        const Icon = KINDS[r.kind as keyof typeof KINDS]?.[1] ?? BellRing;
        return <div key={r.id} className={`card flex items-center gap-3 ${r.active ? '' : 'opacity-50'}`}>
          <Icon size={20} className="shrink-0" />
          <div className="mr-auto min-w-0"><p className="truncate font-semibold">{r.title}</p>
            <p className="text-sm text-slate-500">{new Date(r.next_at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {REPEATS[r.repeat as keyof typeof REPEATS]}</p></div>
          {r.active && <button className="chip chip-on" onClick={() => done(r)}>Done</button>}
          <button aria-label={`Delete ${r.title}`} onClick={() => run(() => supabase.from('reminders').delete().eq('id', r.id))}><Trash2 size={18} /></button>
        </div>;
      })}
    </main>
  );
}
