import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Copy, Download, LogOut, ShieldCheck, Trash2, UserPlus, Volume2, X } from 'lucide-react';
import { supabase } from '../supabase';
import { enablePush } from '../push';

type Contact = { id: string; name: string; alerts_enabled: boolean };
const Switch = ({ on, label, set }: { on: boolean; label: string; set: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={`flex h-7 w-12 shrink-0 rounded-full p-1 transition-colors ${on ? 'justify-end bg-ink' : 'justify-start bg-black/15'}`}>
    <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} className="h-5 w-5 rounded-full bg-white shadow" />
  </button>
);
const row = 'flex w-full items-center gap-3 py-3 text-left font-medium';
const bubble = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mist';

export default function Settings({ uid, email, onDeleted }: { uid: string; email: string; onDeleted: () => void }) {
  const [name, setName] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [cName, setCName] = useState('');
  const [cId, setCId] = useState('');
  const [tts, setTts] = useState(localStorage.getItem('tts') === '1');
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState('');
  const load = async () => {
    const [p, c] = await Promise.all([
      supabase.from('profiles').select('display_name').maybeSingle(),
      supabase.from('emergency_contacts').select('id,name,alerts_enabled')]);
    setName(p.data?.display_name ?? ''); setContacts(c.data ?? []);
    const error = p.error ?? c.error;
    if (error) setNote(`Couldn't load: ${error.message}`);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => { if (note !== 'Saved.') return; const t = setTimeout(() => setNote(''), 2500); return () => clearTimeout(t); }, [note]);
  const run = async (job: () => PromiseLike<any>, done = 'Saved.') => {
    setNote('Working…');
    try { const r = await job(); if (r?.error) throw r.error; await load(); setNote(done); return true; }
    catch (e: any) { setNote(`Not saved: ${e.message ?? 'try again.'}`); return false; }
  };
  const exportData = () => run(async () => {
    const all = await Promise.all([
      supabase.from('conversations').select('title,created_at,messages(role,content,created_at)'),
      supabase.from('health_entries').select('kind,value,recorded_at'),
      supabase.from('reminders').select('title,kind,repeat,next_at,active'),
      supabase.from('documents').select('name,category,size,created_at')]);
    const failed = all.find((r) => r.error);
    if (failed) throw failed.error;
    const [chats, health, reminders, documents] = all.map((r) => r.data);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ chats, health, reminders, documents }, null, 2)], { type: 'application/json' }));
    a.download = 'pulsa-data.json'; a.click();
  }, 'Exported.');
  const removeHistory = () => {
    if (!sure) return setSure(true);
    setSure(false);
    run(async () => { const r = await supabase.from('conversations').delete().eq('user_id', uid); if (!r.error) onDeleted(); return r; }, 'History deleted.');
  };

  return (
    <main className="page">
      <header className="flex flex-col items-center gap-2 rounded-3xl bg-ink px-4 py-6 text-center text-white">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring' }} className="grid h-20 w-20 place-items-center rounded-full bg-white text-3xl font-semibold text-ink">
          {(name || email || 'P').charAt(0).toUpperCase()}
        </motion.div>
        <h1 className="title">{name || 'Your profile'}</h1>
        <p className="break-all text-sm text-white/60">{email}</p>
      </header>

      <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => supabase.from('profiles').upsert({ user_id: uid, display_name: name.trim() })); }}>
        <h2 className="font-semibold">Your name</h2>
        <div className="flex gap-2"><input className="field !bg-mist" aria-label="Your name" placeholder="Shown in alerts" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn">Save</button></div>
      </form>

      <section className="card divide-y divide-black/5 !py-1">
        <div className={row}><span className={bubble}><Volume2 size={18} /></span><span className="mr-auto">Speak replies aloud</span>
          <Switch on={tts} label="Speak replies aloud" set={(v) => { setTts(v); localStorage.setItem('tts', v ? '1' : '0'); }} /></div>
        <button className={row} onClick={() => run(enablePush, 'Notifications are on.')}><span className={bubble}><Bell size={18} /></span>Turn on notifications</button>
        {/iPhone|iPad/.test(navigator.userAgent) && <p className="py-3 text-sm text-slate-500">On iPhone (iOS 16.4 or later), add Pulsa to your home screen first.</p>}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Emergency contacts</h2>
        <p className="text-sm text-slate-500">A contact needs a Pulsa account with notifications on.</p>
        <button className="flex w-full items-center gap-2 rounded-2xl bg-mist p-3 text-left" onClick={() => navigator.clipboard.writeText(uid).then(() => setNote('Saved.'), () => setNote('Select the ID and copy it.'))}>
          <span className="mr-auto min-w-0"><span className="block text-xs text-slate-500">Your Pulsa ID (tap to copy)</span><span className="block select-all break-all font-mono text-xs">{uid}</span></span><Copy size={18} className="shrink-0" />
        </button>
        {contacts.map((c) => <div key={c.id} className="flex items-center gap-3"><span className={bubble}>{c.name.charAt(0).toUpperCase()}</span><span className="mr-auto min-w-0 truncate">{c.name}</span>
          <Switch on={c.alerts_enabled} label={`Alert ${c.name}`} set={(v) => run(() => supabase.from('emergency_contacts').update({ alerts_enabled: v }).eq('id', c.id))} />
          <button aria-label={`Remove ${c.name}`} onClick={() => run(() => supabase.from('emergency_contacts').delete().eq('id', c.id))}><X size={18} /></button></div>)}
        <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => supabase.from('emergency_contacts').insert({ user_id: uid, name: cName.trim(), contact_user_id: cId.trim() }))) { setCName(''); setCId(''); } }}>
          <input className="field !bg-mist" required aria-label="Contact name" placeholder="Contact name" value={cName} onChange={(e) => setCName(e.target.value)} />
          <input className="field !bg-mist" required aria-label="Contact's Pulsa ID" placeholder="Contact's Pulsa ID" value={cId} onChange={(e) => setCId(e.target.value)} />
          <button className="btn flex w-full items-center justify-center gap-2"><UserPlus size={18} />Add contact</button>
        </form>
      </section>

      <section className="card">
        <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} />Privacy</h2>
        <p className="py-2 text-sm text-slate-500">Pulsa stores your chats, name, emergency contacts, health entries, reminders, uploaded documents and notification subscription in Supabase. Documents are not sent to the AI. Messages, audio and camera frames are sent to Groq for processing. Pulsa does not save audio, frames or your location.</p>
        <button className={row} onClick={exportData}><span className={bubble}><Download size={18} /></span>Export my data</button>
        <button className={`${row} text-red-600`} onClick={removeHistory} onBlur={() => setSure(false)}><span className={bubble}><Trash2 size={18} /></span>{sure ? 'Tap again to delete all chats' : 'Delete chat history'}</button>
      </section>

      <button className="card flex w-full items-center justify-center gap-2 font-semibold" onClick={() => supabase.auth.signOut()}><LogOut size={18} />Sign out</button>

      <AnimatePresence>{note && <motion.button role="status" onClick={() => setNote('')} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }}
        className="fixed inset-x-4 top-4 z-40 mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-xl">{note}</motion.button>}</AnimatePresence>
    </main>
  );
}
