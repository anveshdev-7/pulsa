import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { enablePush } from '../push';

type Contact = { id: string; name: string; alerts_enabled: boolean };
export default function Settings({ uid, dark, toggleDark, onDeleted }: { uid: string; dark: boolean; toggleDark: () => void; onDeleted: () => void }) {
  const [name, setName] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [cName, setCName] = useState('');
  const [cId, setCId] = useState('');
  const [tts, setTts] = useState(localStorage.getItem('tts') === '1');
  const [note, setNote] = useState('Loading…');
  const load = async () => {
    const [p, c] = await Promise.all([
      supabase.from('profiles').select('display_name').maybeSingle(),
      supabase.from('emergency_contacts').select('id,name,alerts_enabled')]);
    setName(p.data?.display_name ?? ''); setContacts(c.data ?? []);
    setNote(p.error || c.error ? "Couldn't load settings." : '');
  };
  useEffect(() => { load(); }, []);
  const run = async (job: () => PromiseLike<any>, done = 'Saved.') => {
    setNote('Working…');
    try { const r = await job(); if (r?.error) throw r.error; await load(); setNote(done); }
    catch (e: any) { setNote(e.message ?? 'Something went wrong. Try again.'); }
  };
  const turnOn = () => run(enablePush, 'Notifications are on.');
  const exportData = () => run(async () => {
    const all = await Promise.all([
      supabase.from('conversations').select('title,created_at,messages(role,content,created_at)'),
      supabase.from('health_entries').select('kind,value,recorded_at'),
      supabase.from('reminders').select('title,kind,repeat,next_at,active'),
      supabase.from('documents').select('name,category,size,created_at')]);
    const failed = all.find((r) => r.error);
    if (failed) throw failed.error;
    const [chats, health, reminders, documents] = all.map((r) => r.data);
    const data = { chats, health, reminders, documents };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'pulsa-data.json'; a.click();
  }, 'Exported.');
  const link = 'block font-medium underline underline-offset-4';

  return (
    <main className="page">
      <h1 className="title">Profile</h1>
      <label className="flex gap-2"><input type="checkbox" checked={dark} onChange={toggleDark} />Dark mode</label>
      <p role="status">{note}</p>
      <label className="flex gap-2"><input type="checkbox" checked={tts} onChange={(e) => { setTts(e.target.checked); localStorage.setItem('tts', e.target.checked ? '1' : '0'); }} />Speak replies aloud</label>
      <input className="field" placeholder="Your name (shown in alerts)" value={name} onChange={(e) => setName(e.target.value)} />
      <button className={link} onClick={() => run(() => supabase.from('profiles').upsert({ user_id: uid, display_name: name }))}>Save name</button>
      <button className={link} onClick={turnOn}>Turn on notifications</button>
      {/iPhone|iPad/.test(navigator.userAgent) && <p className="text-sm">On iPhone (iOS 16.4 or later), add Pulsa to your home screen first, then turn on notifications.</p>}
      <h3 className="font-semibold">Emergency contacts</h3>
      <p className="text-sm">A contact needs a Pulsa account with notifications on. Ask for their Pulsa ID. Yours: <code className="break-all">{uid}</code></p>
      {contacts.map((c) => <div key={c.id} className="flex gap-4"><label className="flex gap-2"><input type="checkbox" checked={c.alerts_enabled} onChange={(e) => run(() => supabase.from('emergency_contacts').update({ alerts_enabled: e.target.checked }).eq('id', c.id))} />Alert {c.name}</label>
        <button onClick={() => run(() => supabase.from('emergency_contacts').delete().eq('id', c.id))}>Remove</button></div>)}
      <input className="field" placeholder="Contact name" value={cName} onChange={(e) => setCName(e.target.value)} />
      <input className="field" placeholder="Contact's Pulsa ID" value={cId} onChange={(e) => setCId(e.target.value)} />
      <button className={link} onClick={() => run(() => supabase.from('emergency_contacts').insert({ user_id: uid, name: cName, contact_user_id: cId.trim() }))}>Add contact</button>
      <h3 className="font-semibold">Privacy</h3>
      <p className="text-sm">Pulsa stores your chats, name, emergency contacts, health entries, reminders, uploaded documents and notification subscription in Supabase. Documents are not sent to the AI. Messages, audio and camera frames are sent to Groq for processing. Pulsa does not save audio, frames or your location.</p>
      <button className={link} onClick={exportData}>Export my data</button>
      <button className="block text-red-600" onClick={(e) => { const b = e.currentTarget; if (b.dataset.sure) run(async () => { const r = await supabase.from('conversations').delete().eq('user_id', uid); if (!r.error) onDeleted(); return r; }, 'History deleted.'); else { b.dataset.sure = '1'; b.textContent = 'Tap again to delete all chats'; } }}>Delete chat history</button>
      <button className={link} onClick={() => supabase.auth.signOut()}>Sign out</button>
    </main>
  );
}
