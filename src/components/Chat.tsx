import { useEffect, useRef, useState } from 'react';
import { Phone, Send } from 'lucide-react';
import LogoAssist from './LogoAssist';
import { post, speak } from '../api';
import { supabase } from '../supabase';
import { detectEmergency, emergencyText } from '../safety/emergency';

type Msg = { role: string; content: string; emergency?: boolean };
const Call = () => <a href="tel:112" className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 font-semibold text-white"><Phone size={18} />Call 112</a>;

export default function Chat({ id, onSaved }: { id: string | null; onSaved: () => void }) {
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
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {loading && <p>Loading chat…</p>}
        {!loading && !msgs.length && <h2 className="mt-16 text-center text-2xl font-semibold">Health, made clearer.</h2>}
        {msgs.map((m, i) => m.emergency
          ? <div key={i} role="alert" className="max-w-xl space-y-3 rounded-2xl border-2 border-red-600 p-4"><p>{m.content}</p><Call /></div>
          : <p key={i} className={`w-fit max-w-xl whitespace-pre-wrap rounded-2xl px-4 py-3 ${m.role === 'user' ? 'ml-auto bg-teal-700 text-white' : 'bg-sky-50 dark:bg-slate-800'}`}>{m.content}</p>)}
        {busy && <p className="text-slate-500">Pulsa is replying…</p>}
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </div>
      <form className="space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} />Use detailed mode</label>
        <div className="flex gap-2">
          <input className="field" aria-label="Message" placeholder="Ask a health question" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={busy || loading} aria-label="Send"><Send size={18} /></button>
        </div>
        {alert && <div className="motion-safe:animate-pulse"><Call /></div>}
      </form>
      <LogoAssist alert={alert} onText={(t) => latest.current(t, true)} onFrame={frame} onError={setError} />
    </main>
  );
}
