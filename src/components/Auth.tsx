import { useState } from 'react';
import { supabase } from '../supabase';
import Logo from './Logo';

export default function Auth({ recovery, done }: { recovery: boolean; done: () => void }) {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setNote('');
    const redirectTo = location.origin;
    const { error } = recovery ? await supabase.auth.updateUser({ password })
      : mode === 'in' ? await supabase.auth.signInWithPassword({ email, password })
      : mode === 'up' ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    setBusy(false);
    if (error) setNote(error.message);
    else if (recovery) done();
    else if (mode !== 'in') setNote('Check your email to continue.');
  };
  const label = recovery ? 'Save new password' : { in: 'Sign in', up: 'Sign up', reset: 'Send reset link' }[mode];
  return (
    <form className="m-auto w-full max-w-sm space-y-3 p-6" onSubmit={(e) => { e.preventDefault(); run(); }}>
      <Logo size={56} />
      <h1 className="text-3xl font-semibold tracking-tight">Your health questions, answered.</h1>
      <p className="text-slate-500">Understand health and wellness with AI.</p>
      {!recovery && <input className="field" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />}
      {(recovery || mode !== 'reset') && <input className="field" type="password" required minLength={6} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : label}</button>
      {note && <p role="status" className="text-sm">{note}</p>}
      {!recovery && <div className="flex flex-wrap gap-4 text-sm font-medium">
        <button type="button" onClick={async () => { const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }); if (error) setNote(error.message); }}>Continue with Google</button>
        <button type="button" onClick={() => setMode(mode === 'up' ? 'in' : 'up')}>{mode === 'up' ? 'Sign in' : 'Create account'}</button>
        <button type="button" onClick={() => setMode('reset')}>Forgot password?</button>
      </div>}
    </form>
  );
}
