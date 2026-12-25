import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { History, Phone, Plus, Send } from 'lucide-react';
import Logo from './Logo';
import LogoAssist from './LogoAssist';
import { post, speak } from '../api';
import { supabase } from '../supabase';
import { detectEmergency, emergencyText } from '../safety/emergency';

type Msg = { role: string; content: string; emergency?: boolean };
const Call = () => <a href="tel:112" className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 font-semibold text-white"><Phone size={18} />Call 112</a>;

type Props = { id: string | null; hidden: boolean; list: { id: string; title: string }[]; listError: boolean; reload: () => void; openChat: (id: string | null) => void; show: () => void };
export default function Chat({ id, hidden, list, listError, reload: onSaved, openChat, show }: Props) {
  const [history, setHistory] = useState(false);
  const chatId = useRef(id);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [detailed, setDetailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!id);
  const [error, setError] = useState('');
  const alert = msgs.some((m) => m.emergency);

  useEffect(() => {
    if (!id) return;
    supabase.from('messages').select('role,content,emergency').eq('conversation_id', id).order('created_at')
      .then(({ data, error }) => { setLoading(false); if (error) setError("Couldn't load this chat. Select it again to retry."); else setMsgs(data); });
  }, [id]);

  const notify = () => { post('/api/push/send', {}).catch(() => setError("Couldn't alert your contacts. Call 112 if needed.")); };
  const frame = async (image: string) => {
    setError('');
    try {
      const out = await (await post('/api/vision', { image, conversationId: chatId.current })).json();
      chatId.current = out.conversationId;
      setMsgs((m) => [...m, { role: 'assistant', content: out.reply, emergency: out.emergency }]);
      if (out.emergency) notify();
      onSaved();
    } catch (e: any) { setError(e.message); }
  };

  const send = async (spoken?: string, voice = false): Promise<{ reply: string; emergency: boolean } | null> => {
    let result: { reply: string; emergency: boolean } | null = null;
    const value = (spoken ?? text).trim();
    if (!value) return null;
    if (busy || loading) { if (detectEmergency(value)) { setMsgs((m) => [...m, { role: 'assistant', content: emergencyText(detectEmergency(value)), emergency: true }]); notify(); } setText(value); return null; }
    setText(''); setError(''); setBusy(true);
    // Local check first: the card appears immediately, even if the network or Groq fails.
    const kind = detectEmergency(value);
    if (kind) { notify(); result = { reply: emergencyText(kind), emergency: true }; }
    setMsgs((m) => [...m, { role: 'user', content: value }, ...(kind ? [{ role: 'assistant', content: emergencyText(kind), emergency: true }] : [])]);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch('/api/chat', { method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ text: value, conversationId: chatId.current, detailed }) });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error);
      chatId.current = out.conversationId;
      if (!kind) result = { reply: out.reply, emergency: out.emergency };
      if (!kind) setMsgs((m) => [...m, { role: 'assistant', content: out.reply, emergency: out.emergency }]);
      if (out.emergency && !kind) notify();
      onSaved();
      if (!voice && localStorage.getItem('tts') === '1') speak(out.reply).catch(() => setError('Spoken reply failed.'));
    } catch {
      setError("Pulsa couldn't reply. Please try again. In an emergency, call 112.");
      if (!kind) setText(value);
    }
    setBusy(false);
    return result;
  };

  const latest = useRef(send);
  latest.current = send;

  return (
    <main className={`min-h-0 flex-1 flex-col ${hidden ? 'hidden' : 'flex'}`}>
      <header className="flex items-center gap-2 px-4 pt-4">
        <button className="icon-btn" aria-label="Chat history" aria-expanded={history} onClick={() => setHistory(!history)}><History size={19} /></button>
        <h1 className="mx-auto flex items-center gap-2 font-semibold"><Logo size={22} />Pulsa</h1>
        <button className="icon-btn" aria-label="New chat" onClick={() => openChat(null)}><Plus size={19} /></button>
      </header>
      {history && <div className="card mx-4 mt-2 max-h-56 space-y-1 overflow-y-auto">
        {listError && <button onClick={onSaved}>Couldn't load history. Retry</button>}
        {!listError && !list.length && <p className="text-sm text-slate-500">No chats yet.</p>}
        {list.map((c) => <button key={c.id} className="block w-full truncate py-1 text-left text-sm" onClick={() => openChat(c.id)}>{c.title}</button>)}
      </div>}
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {loading && <p>Loading chat…</p>}
        {!loading && !msgs.length && <div className="mt-12 flex flex-col items-center gap-3 text-center"><Logo size={64} /><h2 className="title">Your health questions, answered.</h2><p className="text-slate-500">Health, made clearer.</p></div>}
        {msgs.map((m, i) => m.emergency
          ? <div key={i} role="alert" className="max-w-xl space-y-3 rounded-3xl border-2 border-red-600 bg-white p-4 dark:bg-ink"><p>{m.content}</p><Call /></div>
          : <p key={i} className={`w-fit max-w-[85%] whitespace-pre-wrap rounded-3xl px-4 py-3 ${m.role === 'user' ? 'ml-auto bg-ink text-white dark:bg-white dark:text-ink' : 'bg-white shadow-sm dark:bg-ink'}`}>{m.content}</p>)}
        {busy && <p className="text-slate-500">Pulsa is replying…</p>}
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>
      <form className="space-y-2 px-4 pb-24" onSubmit={(e) => { e.preventDefault(); send(); }}>
        {alert && <div className="motion-safe:animate-pulse"><Call /></div>}
        <label className="flex gap-2 text-sm"><input type="checkbox" className="accent-ink" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} />Detailed answers</label>
        {/* Room on the right for the floating assist button. */}
        <div className="flex gap-2 pr-16">
          <input className="field" aria-label="Message" placeholder="Ask a health question" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={busy || loading} aria-label="Send"><Send size={18} /></button>
        </div>
        <p className="pr-16 text-center text-[11px] text-slate-500">General information only. Not a diagnosis or a substitute for medical care.</p>
      </form>
      {createPortal(<LogoAssist alert={alert} onText={(t) => { show(); return latest.current(t, true); }} onFrame={(i) => { show(); return frame(i); }} onError={(m) => { show(); setError(m); }} />, document.body)}
    </main>
  );
}
