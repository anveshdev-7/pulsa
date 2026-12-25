import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, MapPin, Mic, Phone } from 'lucide-react';
import Logo from './Logo';
import { post } from '../api';

type Props = { alert: boolean; onText: (t: string) => Promise<{ reply: string; emergency: boolean } | null>; onFrame: (image: string) => Promise<void>; onError: (m: string) => void };
export default function LogoAssist({ alert, onText, onFrame, onError }: Props) {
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
  const item = 'flex items-center gap-2 p-2';

  return (
    <div className="fixed bottom-28 right-4 z-20 flex flex-col items-end gap-2">
      {cam && <div className="rounded-2xl bg-white p-2 shadow-xl dark:bg-slate-900">
        <video className="w-64 rounded-xl" autoPlay playsInline muted ref={(v) => { video.current = v; if (v && v.srcObject !== cam) v.srcObject = cam; }} />
        <button className={item} onClick={capture}>Capture</button><button className={item} onClick={closeCam}>Cancel</button></div>}
      {open && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <button className={item} onClick={talk} disabled={busy}><Mic size={18} />{status ? 'End voice chat' : 'Voice chat'}</button>
        <button className={item} disabled={busy} onClick={() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(setCam, () => onError('Camera unavailable.'))}><Camera size={18} />Use camera</button>
        <button className={item} onClick={nearby}><MapPin size={18} />Find nearby care</button>
        {map && <a className={item} href={map} target="_blank" rel="noreferrer">Open map</a>}
        <a className={item} href="tel:112"><Phone size={18} />Call 112</a>
      </motion.div>}
      {status && <button role="status" onClick={talk} className="rounded-full bg-slate-800 px-4 py-2 text-sm text-white">{status} Tap to end</button>}
      <button aria-label="Voice and emergency actions" onClick={() => setOpen(!open)}
        className={`grid h-14 w-14 place-items-center rounded-full text-white shadow-lg ${alert ? 'bg-red-600 motion-safe:animate-pulse' : 'bg-ink ring-1 ring-white/20'}`}>
        {status ? <Mic /> : <Logo size={30} />}</button>
    </div>
  );
}
