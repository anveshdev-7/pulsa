import { supabase } from './supabase';
export async function post(path: string, body: object) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(path, { method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Request failed. Try again.');
  return r;
}
export async function speak(text: string) {
  for (const part of text.match(/.{1,200}(\s|$)|.{1,200}/gs) ?? []) {
    const url = URL.createObjectURL(await (await post('/api/tts', { text: part })).blob());
    await new Promise((done, fail) => { const a = new Audio(url); a.onended = done; a.play().catch(fail); });
    URL.revokeObjectURL(url);
  }
}
