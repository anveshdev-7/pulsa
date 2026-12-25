import { useCallback, useEffect, useState } from 'react';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { supabase } from '../supabase';

type Doc = { id: string; name: string; category: string; path: string; size: number; created_at: string };
const CATEGORIES = ['Reports', 'Prescriptions', 'Bills', 'Insurance', 'Other'];
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export default function Vault({ uid }: { uid: string }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [filter, setFilter] = useState('All');
  const [category, setCategory] = useState('Reports');
  const [note, setNote] = useState('Loading…');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('documents').select('id,name,category,path,size,created_at').order('created_at', { ascending: false });
    setDocs(data ?? []); setNote(error ? "Couldn't load your documents." : '');
  }, []);
  useEffect(() => { load(); }, [load]);

  const upload = async (file?: File) => {
    if (!file) return;
    if (!TYPES.includes(file.type) || file.size > 10 * 1024 * 1024) return setNote('Choose a PDF, JPG, PNG or WebP up to 10 MB.');
    setBusy(true); setNote('Uploading…');
    // A random path inside the user's own folder; the real file name is only kept in the table.
    const path = `${uid}/${crypto.randomUUID()}`;
    const up = await supabase.storage.from('vault').upload(path, file, { contentType: file.type });
    let failed = up.error?.message;
    if (!failed) {
      const { error } = await supabase.from('documents').insert({ user_id: uid, name: file.name.slice(0, 120), category, path, size: file.size });
      if (error) { failed = error.message; await supabase.storage.from('vault').remove([path]); }
    }
    setBusy(false);
    if (failed) return setNote(`Upload failed: ${failed}`);
    await load();
  };
  const open = async (d: Doc) => {
    const { data, error } = await supabase.storage.from('vault').createSignedUrl(d.path, 60, { download: d.name });
    if (error) setNote("Couldn't open that file."); else location.assign(data.signedUrl);
  };
  const remove = async (d: Doc) => {
    if (!confirm(`Delete "${d.name}"? This can't be undone.`)) return;
    const file = await supabase.storage.from('vault').remove([d.path]);
    const row = file.error ? file : await supabase.from('documents').delete().eq('id', d.id);
    if (row.error) setNote("Couldn't delete. Try again."); else await load();
  };
  const shown = docs.filter((d) => filter === 'All' || d.category === filter);

  return (
    <main className="page">
      <h1 className="title">Document vault</h1>
      <div className="card space-y-3">
        <p className="text-sm text-slate-500">Private to your account. PDF or photo, up to 10 MB.</p>
        <select className="field" aria-label="Category for upload" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <label className={`btn flex cursor-pointer items-center justify-center gap-2 ${busy ? 'opacity-50' : ''}`}><Upload size={18} />Upload document
          <input type="file" className="sr-only" disabled={busy} accept={TYPES.join(',')} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {['All', ...CATEGORIES].map((c) => <button key={c} onClick={() => setFilter(c)} className={`chip ${filter === c ? 'chip-on' : ''}`}>{c}</button>)}
      </div>
      {note && <p role="status" className="text-sm">{note}</p>}
      {!note && !shown.length && <p className="text-center text-slate-500">No documents here yet.</p>}
      {shown.map((d) => <div key={d.id} className="card flex items-center gap-3">
        <FileText size={20} className="shrink-0" />
        <div className="mr-auto min-w-0"><p className="truncate font-semibold">{d.name}</p>
          <p className="text-sm text-slate-500">{d.category} · {new Date(d.created_at).toLocaleDateString()} · {d.size < 1048576 ? `${Math.ceil(d.size / 1024)} KB` : `${(d.size / 1048576).toFixed(1)} MB`}</p></div>
        <button aria-label={`Download ${d.name}`} onClick={() => open(d)}><Download size={18} /></button>
        <button aria-label={`Delete ${d.name}`} onClick={() => remove(d)}><Trash2 size={18} /></button>
      </div>)}
    </main>
  );
}
