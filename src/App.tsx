import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogOut, Moon, Plus } from 'lucide-react';
import { supabase } from './supabase';
import Auth from './components/Auth';
import Settings from './components/Settings';
import Chat from './components/Chat';

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  const [list, setList] = useState<{ id: string; title: string }[]>([]);
  const [open, setOpen] = useState<{ id: string | null; key: number }>({ id: null, key: 0 });
  const [settings, setSettings] = useState(false);
  const [listError, setListError] = useState(false);
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const uid = session?.user.id;

  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => { setSession(s); if (event === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('conversations').select('id,title').order('created_at', { ascending: false });
    setListError(!!error); if (data) setList(data);
  }, []);
  useEffect(() => { setList([]); setOpen({ id: null, key: Date.now() }); if (uid) load(); }, [uid, load]);

  return (
    <div className="flex h-dvh flex-col font-sans">
      {session === undefined ? <p className="m-auto">Loading…</p>
        : !session || recovery ? <Auth recovery={recovery} done={() => setRecovery(false)} />
        : <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="flex max-h-40 shrink-0 flex-col gap-2 overflow-y-auto bg-slate-50 p-3 dark:bg-slate-900 md:max-h-none md:w-64">
            <div className="flex items-center gap-3"><strong className="mr-auto text-xl">Pulsa</strong>
              <button aria-label="Toggle dark mode" onClick={() => setDark(!dark)}><Moon size={18} /></button>
              <button aria-label="Sign out" onClick={() => supabase.auth.signOut()}><LogOut size={18} /></button></div>
            <button className="btn flex items-center gap-2" onClick={() => { setSettings(false); setOpen({ id: null, key: Date.now() }); }}><Plus size={18} />New chat</button>
            <button className="text-left" onClick={() => setSettings(!settings)}>{settings ? 'Back to chat' : 'Settings'}</button>
            {listError && <button onClick={load}>Couldn't load history. Retry</button>}
            {list.map((c) => <button key={c.id} className="shrink-0 truncate text-left text-sm" onClick={() => { setSettings(false); setOpen({ id: c.id, key: Date.now() }); }}>{c.title}</button>)}
          </aside>
          {settings ? <Settings uid={uid!} onDeleted={() => { setOpen({ id: null, key: Date.now() }); load(); }} /> : <Chat key={open.key} id={open.id} onSaved={load} />}
        </div>}
      <footer className="p-2 text-center text-xs text-slate-500">Pulsa gives general health information. It does not diagnose or prescribe and is not a substitute for medical care.</footer>
    </div>
  );
}
