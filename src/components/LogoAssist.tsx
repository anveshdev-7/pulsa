import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, HeartPulse, MapPin, Mic, Phone } from 'lucide-react';
import { post } from '../api';

type Props = { alert: boolean; onText: (t: string) => void; onFrame: (image: string) => Promise<void>; onError: (m: string) => void };
export default function LogoAssist({ alert, onText, onFrame, onError }: Props) {
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [map, setMap] = useState('');
  const rec = useRef<MediaRecorder>();
  const video = useRef<HTMLVideoElement | null>(null);

  const talk = async () => {
    if (recording) return rec.current?.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream), chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop()); setRecording(false); setBusy(true);
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const res = await post('/api/stt', { audio: String(reader.result).split(',')[1], type: r.mimeType });
            onText((await res.json()).text); // send() runs the local check on the transcript
          } catch { onError('Voice failed. Try again or type. In an emergency, call 112.'); }
          setBusy(false);
        };
        reader.readAsDataURL(new Blob(chunks, { type: r.mimeType }));
      };
      rec.current = r; r.start(); setRecording(true);
    } catch { onError('Microphone unavailable. Check browser permissions.'); }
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
    <div className="fixed bottom-44 right-4 z-20 flex flex-col items-end gap-2">
      {cam && <div className="rounded-2xl bg-white p-2 shadow-xl dark:bg-slate-900">
        <video className="w-64 rounded-xl" autoPlay playsInline muted ref={(v) => { video.current = v; if (v && v.srcObject !== cam) v.srcObject = cam; }} />
        <button className={item} onClick={capture}>Capture</button><button className={item} onClick={closeCam}>Cancel</button></div>}
      {open && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <button className={item} onClick={talk} disabled={busy}><Mic size={18} />{recording ? 'Stop recording' : 'Talk'}</button>
        <button className={item} disabled={busy} onClick={() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(setCam, () => onError('Camera unavailable.'))}><Camera size={18} />Use camera</button>
        <button className={item} onClick={nearby}><MapPin size={18} />Find nearby care</button>
        {map && <a className={item} href={map} target="_blank" rel="noreferrer">Open map</a>}
        <a className={item} href="tel:112"><Phone size={18} />Call 112</a>
      </motion.div>}
      <button aria-label="Voice and emergency actions" onClick={() => setOpen(!open)}
        className={`rounded-full p-4 text-white shadow-lg ${alert ? 'bg-red-600 motion-safe:animate-pulse' : 'bg-teal-700'}`}>
        {recording ? <Mic /> : <HeartPulse />}</button>
    </div>
  );
}
