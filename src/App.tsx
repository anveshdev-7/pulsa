import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Bell, FolderLock, Home, MessageCircle, UserRound } from 'lucide-react';
import { supabase } from './supabase';
import Auth from './components/Auth';
import Chat from './components/Chat';
import Dashboard from './components/Dashboard';
import Reminders from './components/Reminders';
import Vault from './components/Vault';
import Settings from './components/Settings';

export type Tab = 'home' | 'chat' | 'reminders' | 'vault' | 'profile';
const TABS = [['home', 'Home', Home], ['chat', 'Chat', MessageCircle], ['reminders', 'Reminders', Bell], ['vault', 'Vault', FolderLock], ['profile', 'Profile', UserRound]] as const;

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  const [list, setList] = useState<{ id: string; title: string }[]>([]);
  const [open, setOpen] = useState<{ id: string | null; key: number }>({ id: null, key: 0 });
  const [tab, setTab] = useState<Tab>('home');
  const [listError, setListError] = useState(false);
  const [dark, setDark] = useState(() => { const s = localStorage.getItem('theme'); return s ? s === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; });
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
  useEffect(() => { setList([]); setOpen({ id: null, key: Date.now() }); setTab('home'); if (uid) load(); }, [uid, load]);
  const openChat = (id: string | null) => { setOpen({ id, key: Date.now() }); setTab('chat'); };
  const toggleDark = () => { localStorage.setItem('theme', dark ? 'light' : 'dark'); setDark(!dark); };

  return (
    <div className="mx-auto flex h-dvh w-full max-w-2xl flex-col font-sans">
      {session === undefined ? <p className="m-auto">Loading…</p>
        : !session || recovery ? <Auth recovery={recovery} done={() => setRecovery(false)} />
        : <>
          {tab === 'home' && <Dashboard uid={uid!} go={setTab} ask={() => openChat(null)} />}
          {/* Chat stays mounted so voice and camera keep working from every tab. */}
          <Chat key={open.key} id={open.id} hidden={tab !== 'chat'} list={list} listError={listError} reload={load} openChat={openChat} show={() => setTab('chat')} />
          {tab === 'reminders' && <Reminders uid={uid!} />}
          {tab === 'vault' && <Vault uid={uid!} />}
          {tab === 'profile' && <Settings uid={uid!} dark={dark} toggleDark={toggleDark} onDeleted={() => { setOpen({ id: null, key: Date.now() }); load(); }} />}
          <nav aria-label="Main" className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-sm justify-between rounded-full bg-ink p-2 shadow-xl dark:ring-1 dark:ring-white/10">
            {TABS.map(([id, label, Icon]) => <button key={id} aria-label={label} title={label} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}
              className={`grid h-12 w-12 place-items-center rounded-full transition ${tab === id ? 'bg-white text-ink' : 'text-white'}`}><Icon size={21} /></button>)}
          </nav>
        </>}
    </div>
  );
}
