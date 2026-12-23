import { auth, groq } from './_lib.js';
export default async function handler(req: any, res: any) {
  if (!(await auth(req, res))) return;
  try {
    const { audio, type } = req.body;
    const form = new FormData();
    form.append('model', process.env.GROQ_STT_MODEL!);
    form.append('file', new Blob([Buffer.from(audio, 'base64')], { type }), type.includes('mp4') ? 'a.mp4' : 'a.webm');
    res.json({ text: (await (await groq('audio/transcriptions', form)).json()).text });
  } catch { res.status(502).json({ error: 'Voice failed. Please try again.' }); }
}
