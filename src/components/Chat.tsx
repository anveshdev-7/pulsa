import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { History, Phone, Plus, Send, Trash2, X } from 'lucide-react';
import Logo from './Logo';
import LogoAssist from './LogoAssist';
import { post, speak } from '../api';
import { supabase } from '../supabase';
import { detectEmergency, emergencyText } from '../safety/emergency';

type Msg = { role: string; content: string; emergency?: boolean };
const Call = () => <a href="tel:112" className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 font-semibold text-white"><Phone size={18} />Call 112</a>;

type Props = { id: string | null; hidden: boolean; list: { id: string; title: string }[]; listError: boolean; reload: () => void; openChat: (id: string | null) => void; show: () => void };
export default function Chat({ id, hidden, list, listError, reload: onSaved, openChat, show }: Props) {
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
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

  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, busy, hidden]);
  const remove = async (chat: string) => {
    if (confirmId !== chat) return setConfirmId(chat);
    setConfirmId('');
    const { error } = await supabase.from('conversations').delete().eq('id', chat);
    if (error) return setError(`Couldn't delete: ${error.message}`);
    onSaved();
    if (chat === chatId.current) openChat(null);
  };

  const latest = useRef(send);
  latest.current = send;

  const shown = list.filter((c) => (c.title ?? '').toLowerCase().includes(query.toLowerCase()));

  return (
    <main className={`relative min-h-0 flex-1 ${hidden ? 'hidden' : 'flex'}`}>
      {drawer && <button aria-label="Close chat history" className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setDrawer(false)} />}
      <aside aria-label="Chat history" className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85%] flex-col gap-3 bg-white p-4 shadow-2xl transition-transform duration-300 lg:visible lg:static lg:z-auto lg:translate-x-0 lg:shadow-none ${drawer ? 'visible translate-x-0' : 'invisible -translate-x-full'} lg:mb-24 lg:mt-4 lg:rounded-3xl`}>
        <div className="flex items-center gap-2"><Logo size={22} /><strong className="mr-auto">Chats</strong>
          <button className="lg:hidden" aria-label="Close" onClick={() => setDrawer(false)}><X size={20} /></button></div>
        <button className="btn flex items-center justify-center gap-2" onClick={() => openChat(null)}><Plus size={18} />New chat</button>
        <input className="field !bg-mist !py-2 text-sm" aria-label="Search chats" placeholder="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {listError && <button onClick={onSaved}>Couldn't load history. Retry</button>}
          {!listError && !shown.length && <p className="p-2 text-sm text-slate-500">{query ? 'No matching chats.' : 'No chats yet.'}</p>}
          {shown.map((c) => <div key={c.id} className={`flex items-center rounded-2xl ${c.id === chatId.current ? 'bg-mist font-semibold' : 'hover:bg-mist'}`}>
            <button className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm" onClick={() => c.id === chatId.current ? setDrawer(false) : openChat(c.id)}>{c.title}</button>
            <button aria-label={confirmId === c.id ? `Confirm delete ${c.title}` : `Delete ${c.title}`} onClick={() => remove(c.id)} onBlur={() => setConfirmId('')}
              className={`m-1 flex h-8 shrink-0 items-center justify-center rounded-full ${confirmId === c.id ? 'bg-red-600 px-3 text-xs text-white' : 'w-8 text-slate-400 hover:text-red-600'}`}>
              {confirmId === c.id ? 'Delete?' : <Trash2 size={16} />}</button>
          </div>)}
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 px-4 pt-4">
          <button className="icon-btn lg:invisible" aria-label="Chat history" aria-expanded={drawer} onClick={() => setDrawer(true)}><History size={19} /></button>
          <h1 className="mx-auto flex items-center gap-2 font-semibold"><Logo size={22} />Pulsa</h1>
          <button className="icon-btn" aria-label="New chat" onClick={() => openChat(null)}><Plus size={19} /></button>
        </header>
        <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          {loading && <p>Loading chat…</p>}
          {!loading && !msgs.length && <div className="mt-8 flex flex-col items-center gap-3 text-center"><Logo size={56} /><h2 className="title">Your health questions, answered.</h2><p className="text-slate-500">Health, made clearer.</p>
            <div className="mt-3 w-full max-w-sm space-y-2">
              {['How much water should I drink in a day?', 'How can I sleep better?', 'What makes a balanced meal?'].map((q) => <button key={q} className="card block w-full !py-3 text-left text-sm" onClick={() => send(q)}>{q}</button>)}
            </div></div>}
          {msgs.map((m, i) => m.emergency
            ? <div key={i} role="alert" className="msg max-w-xl space-y-3 rounded-3xl border-2 border-red-600 bg-white p-4"><p>{m.content}</p><Call /></div>
            : <p key={i} className={`msg w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-3xl px-4 py-3 ${m.role === 'user' ? 'ml-auto bg-ink text-white' : 'bg-white shadow-sm'}`}>{m.content}</p>)}
          {busy && <div role="status" aria-label="Pulsa is replying" className="flex w-fit gap-1 rounded-3xl bg-white px-4 py-4 shadow-sm">{[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-ink/50" style={{ animationDelay: `${d * 0.15}s` }} />)}</div>}
          {error && <p role="alert" className="text-red-600">{error}</p>}
        </div>
        <form className="space-y-2 px-4 pb-24" onSubmit={(e) => { e.preventDefault(); send(); }}>
          {alert && <div className="motion-safe:animate-pulse"><Call /></div>}
          <label className="flex gap-2 text-sm"><input type="checkbox" className="accent-ink" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} />Detailed answers</label>
          {/* Room on the right for the floating assist button. */}
          <div className="flex items-end gap-2 pr-16 lg:pr-0">
            <textarea className="field max-h-32 resize-none !rounded-3xl" rows={Math.min(4, text.split('\n').length)} aria-label="Message" placeholder="Ask a health question" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            <button className="btn" disabled={busy || loading || !text.trim()} aria-label="Send"><Send size={18} /></button>
          </div>
          <p className="pr-16 text-center text-[11px] text-slate-500 lg:pr-0">General information only. Not a diagnosis or a substitute for medical care.</p>
        </form>
      </div>
      {createPortal(<LogoAssist compact={!hidden} alert={alert} onText={(t) => { show(); return latest.current(t, true); }} onFrame={(i) => { show(); return frame(i); }} onError={(m) => { show(); setError(m); }} />, document.body)}
    </main>
  );
}
