import { auth, groq } from './_lib.js';
export default async function handler(req: any, res: any) {
  if (!(await auth(req, res))) return;
  try {
    const r = await groq('audio/speech', { model: process.env.GROQ_TTS_MODEL, voice: 'troy', response_format: 'wav', input: String(req.body.text).slice(0, 200) });
    res.setHeader('Content-Type', 'audio/wav');
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch { res.status(502).json({ error: 'Speech failed.' }); }
}
