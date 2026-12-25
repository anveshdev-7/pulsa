import { auth, groq } from './_lib.js';
import { detectEmergency, emergencyText } from '../src/safety/emergency.js';
const ask = async (model: string, content: unknown) =>
  String((await (await groq('chat/completions', { model, messages: [{ role: 'user', content }] })).json()).choices[0].message.content);

// The frame lives only in this request. It is never stored or logged.
export default async function handler(req: any, res: any) {
  const s = await auth(req, res);
  if (!s) return;
  try {
    const reply = await ask(process.env.GROQ_VISION_MODEL!, [
      { type: 'text', text: 'Describe only the visible features. Flag anything that looks serious and, if so, start with EMERGENCY. Never diagnose, name a disease or suggest medication.' },
      { type: 'image_url', image_url: { url: req.body.image } },
    ]);
    const verdict = (await ask(process.env.GROQ_SAFETY_MODEL!, `Classify this health app reply. One word: EMERGENCY, UNSAFE (diagnosis, medication advice or harmful) or SAFE.\n\n${reply}`)).trim().toUpperCase();
    if (!/^(SAFE|UNSAFE|EMERGENCY)/.test(verdict)) throw new Error('safety');
    const emergency = /^EMERGENCY/i.test(reply) || verdict.startsWith('EMERGENCY') || !!detectEmergency(reply);
    const out = emergency ? emergencyText(null) : verdict.startsWith('UNSAFE') ? "I can't describe this. Please ask a health professional."
      : `${reply}\n\nThis is general information, not a substitute for professional medical advice.`;
    let id = req.body.conversationId;
    if (id && !(await s.db.from('conversations').select('id').eq('id', id).eq('user_id', s.user.id).single()).data) id = null;
    id ??= (await s.db.from('conversations').insert({ user_id: s.user.id, title: 'Camera check' }).select('id').single()).data!.id;
    await s.db.from('messages').insert({ conversation_id: id, user_id: s.user.id, role: 'assistant', content: out, emergency });
    res.json({ reply: out, emergency, conversationId: id });
  } catch { res.status(502).json({ error: "Couldn't check the image. Try again. In an emergency, call 112." }); }
}
