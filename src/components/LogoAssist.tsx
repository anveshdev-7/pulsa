import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, ExternalLink, MapPin, Mic, MicOff, Phone, X } from 'lucide-react';
import Logo from './Logo';
import { post } from '../api';

type Props = { compact: boolean; alert: boolean; onText: (t: string) => Promise<{ reply: string; emergency: boolean } | null>; onFrame: (image: string) => Promise<void>; onError: (m: string) => void };
export default function LogoAssist({ compact, alert, onText, onFrame, onError }: Props) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [map, setMap] = useState('');
  const video = useRef<HTMLVideoElement | null>(null);

  // Speech to speech: listen, detect the pause, reply aloud, listen again.
  // A transcript is still made behind the scenes so the safety checks can run on it.
  const session = useRef<{ stop: () => void }>();
  useEffect(() => () => session.current?.stop(), []);

  const talk = async () => {
    if (session.current) return session.current.stop();
    const ctx = new AudioContext(); // created on the tap, so iPhone allows playback
    let alive = true, stream: MediaStream | undefined, source: AudioBufferSourceNode | undefined;
    const stop = () => {
      if (!alive) return;
      alive = false; session.current = undefined; setStatus('');
      stream?.getTracks().forEach((t) => t.stop()); source?.stop(); speechSynthesis.cancel(); ctx.close();
    };
    session.current = { stop };

    const listen = (analyser: AnalyserNode) => new Promise<Blob | null>((done) => {
      const r = new MediaRecorder(stream!), chunks: Blob[] = [], data = new Float32Array(analyser.fftSize);
      let heard = false, quiet = 0, total = 0;
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => { clearInterval(timer); done(heard && alive ? new Blob(chunks, { type: r.mimeType }) : null); };
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        const loud = Math.sqrt(data.reduce((n, v) => n + v * v, 0) / data.length) > 0.03;
        heard ||= loud; quiet = loud ? 0 : quiet + 100; total += 100;
        if (r.state === 'recording' && (!alive || (heard && quiet >= 1500) || (!heard && total >= 8000) || total >= 30000)) r.stop();
      }, 100);
      r.start();
    });

    const say = async (text: string) => {
      try {
        for (const part of text.match(/.{1,200}(\s|$)|.{1,200}/gs) ?? []) {
          const buffer = await ctx.decodeAudioData(await (await post('/api/tts', { text: part })).arrayBuffer());
          if (!alive) return;
          await new Promise((done) => { source = ctx.createBufferSource(); source.buffer = buffer; source.connect(ctx.destination); source.onended = done; source.start(); });
        }
      } catch { // Groq speech failed: use the device voice so the reply is still heard.
        if (!alive) return;
        await new Promise((done) => { const u = new SpeechSynthesisUtterance(text); u.onend = u.onerror = done; speechSynthesis.speak(u); });
      }
    };

    try {
      await ctx.resume();
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!alive) return stream.getTracks().forEach((t) => t.stop());
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      while (alive) {
        setStatus('Listening…');
        const audio = await listen(analyser);
        if (!audio) break;
        setStatus('Thinking…');
        const encoded = await new Promise<string>((done) => { const f = new FileReader(); f.onload = () => done(String(f.result).split(',')[1]); f.readAsDataURL(audio); });
        const { text } = await (await post('/api/stt', { audio: encoded, type: audio.type })).json();
        if (!alive || !text?.trim()) break;
        const out = await onText(text); // send() runs the local emergency check first
        if (!alive) break;
        setStatus('Speaking…');
        await say(out?.reply ?? "Sorry, I couldn't reply. In an emergency, call 1 1 2.");
        if (!out || out.emergency) break; // in an emergency, stop chatting
      }
    } catch { onError('Voice failed. Check microphone permission and try again. In an emergency, call 112.'); }
    stop();
  };
  const closeCam = () => { cam?.getTracks().forEach((t) => t.stop()); setCam(null); };
  const capture = async () => {
    const v = video.current!, c = document.createElement('canvas');
    if (!v.videoWidth) return;
    c.width = 640; c.height = (640 * v.videoHeight) / v.videoWidth;
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    closeCam(); setBusy(true);
    await onFrame(c.toDataURL('image/jpeg', 0.8));
    setBusy(false);
  };
  // Location is requested only on this tap, and never stored.
  const nearby = () => navigator.geolocation.getCurrentPosition(
    ({ coords }) => setMap(`https://www.google.com/maps/search/hospital+clinic/@${coords.latitude},${coords.longitude},14z`),
    () => onError('Location unavailable. Check browser permissions.'));
  const item = 'flex w-full items-center gap-3 rounded-2xl p-2 text-left font-medium hover:bg-mist disabled:opacity-50';
  const bubble = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mist';
  const pick = (run: () => void) => () => { setOpen(false); run(); };

  return (
    <>
      {open && <button aria-label="Close assist menu" className="fixed inset-0 z-20 cursor-default bg-black/20" onClick={() => setOpen(false)} />}
      <div className="fixed bottom-28 right-4 z-20 flex flex-col items-end gap-3" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
        {cam && <div className="rounded-3xl bg-white p-2 shadow-2xl">
          <video className="w-64 rounded-2xl" autoPlay playsInline muted ref={(v) => { video.current = v; if (v && v.srcObject !== cam) v.srcObject = cam; }} />
          <div className="mt-2 flex gap-2"><button className="btn flex-1" onClick={capture}>Capture</button><button className="btn !bg-mist !text-ink" onClick={closeCam}>Cancel</button></div></div>}
        <AnimatePresence>
          {open && <motion.div initial={{ opacity: 0, y: 12, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.9 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            style={{ transformOrigin: 'bottom right' }} className="w-64 rounded-3xl bg-white p-2 shadow-2xl">
            <button className={item} disabled={busy} onClick={pick(talk)}><span className={bubble}>{status ? <MicOff size={18} /> : <Mic size={18} />}</span>{status ? 'End voice chat' : 'Voice chat'}</button>
            <button className={item} disabled={busy} onClick={pick(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(setCam, () => onError('Camera unavailable.')))}><span className={bubble}><Camera size={18} /></span>Use camera</button>
            <button className={item} onClick={nearby}><span className={bubble}><MapPin size={18} /></span>Find nearby care</button>
            {map && <a className={item} href={map} target="_blank" rel="noreferrer"><span className={bubble}><ExternalLink size={18} /></span>Open map</a>}
            <a className="mt-1 flex items-center justify-center gap-2 rounded-2xl bg-red-600 p-3 font-semibold text-white" href="tel:112"><Phone size={18} />Call 112</a>
          </motion.div>}
        </AnimatePresence>
        {status && <button onClick={talk} className="flex items-center gap-3 rounded-full bg-white py-2 pl-4 pr-2 text-sm font-medium shadow-xl">
          <span aria-hidden="true" className="flex h-4 items-center gap-0.5">{[0, 1, 2, 3].map((i) => <motion.span key={i} className="w-1 rounded-full bg-ink" animate={{ height: [4, 16, 4] }} transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.12 }} />)}</span>
          <span role="status">{status}</span><span className="rounded-full bg-ink px-3 py-1 text-white">End</span></button>}
        <motion.button aria-label="Voice and emergency actions" aria-expanded={open} onClick={() => setOpen(!open)} whileTap={{ scale: 0.92 }} layout
          className={`relative flex h-14 items-center gap-2 rounded-full pl-2 text-white shadow-xl ring-4 ring-white ${open || compact ? 'w-14' : 'pr-5'} ${alert ? 'bg-red-600' : 'bg-ink'}`}>
          {(alert || status) && <span aria-hidden="true" className={`absolute inset-0 -z-10 rounded-full motion-safe:animate-ping ${alert ? 'bg-red-600/60' : 'bg-ink/30'}`} />}
          <motion.span layout className={`grid h-10 w-10 place-items-center rounded-full bg-white ${alert ? 'text-red-600' : 'text-ink'}`}>
            {open ? <X size={20} /> : alert ? <Phone size={20} /> : status ? <Mic size={20} /> : <Logo size={26} />}</motion.span>
          {!open && !compact && <motion.span layout className="font-semibold">{alert ? 'Help' : 'Assist'}</motion.span>}
        </motion.button>
      </div>
    </>
  );
}
