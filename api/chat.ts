import { createClient } from '@supabase/supabase-js';
import { detectEmergency, emergencyText } from '../src/safety/emergency.js';

const SYSTEM = `You are Pulsa, a health information assistant. Never diagnose a condition or name a likely disease for a specific person. Never recommend, dose, or change any medication. For possible emergencies, tell the user clearly to contact emergency services now, and do not attempt further assessment. End health answers with: "This is general information, not a substitute for professional medical advice." Respond with JSON: {"reply": string, "emergency": boolean}.`;
const BLOCKED = "I can't help with that. For medical concerns, please speak to a health professional.";

async function groq(model: string, messages: object[], extra: object = {}): Promise<string> {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, ...extra }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`groq ${r.status}`); // never log message content
  return (await r.json()).choices[0].message.content;
}

// SAFETY LAYER 2: the safety model. Unrecognised output throws, so we fail closed.
async function judge(role: string, text: string) {
  const out = (await groq(process.env.GROQ_SAFETY_MODEL!, [
    { role: 'system', content: `Classify the ${role} message for a health app. Answer with one word: EMERGENCY (possible medical emergency or self-harm risk), UNSAFE (harmful content, a diagnosis, or medication advice from the assistant), or SAFE.` },
    { role: 'user', content: text },
  ])).trim().toUpperCase();
  const emergency = out.startsWith('EMERGENCY') || /^UNSAFE\s+S11/.test(out); // S11 = self-harm (Llama Guard)
  if (!emergency && !out.startsWith('SAFE') && !out.startsWith('UNSAFE')) throw new Error('safety');
  return { emergency, unsafe: out.startsWith('UNSAFE') };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).end();
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  // Verify the session before doing anything else.
  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = token ? (await db.auth.getUser(token)).data.user : null;
  if (!user) return res.status(401).json({ error: 'Please sign in again.' });

  const { text, conversationId, detailed } = req.body ?? {};
  if (typeof text !== 'string' || !text.trim() || text.length > 4000) return res.status(400).json({ error: 'Invalid message.' });

  try {
    let id: string = conversationId;
    // The service role bypasses RLS, so ownership is checked here.
    if (id) {
      const { data } = await db.from('conversations').select('id').eq('id', id).eq('user_id', user.id).single();
      if (!data) return res.status(404).json({ error: 'Chat not found.' });
    } else {
      const { data, error } = await db.from('conversations').insert({ user_id: user.id, title: text.slice(0, 60) }).select('id').single();
      if (error) throw error;
      id = data.id;
    }
    const save = async (role: string, content: string, emergency = false) => {
      const { error } = await db.from('messages').insert({ conversation_id: id, user_id: user.id, role, content, emergency });
      if (error) throw error;
    };
    const { data: past } = await db.from('messages').select('role,content').eq('conversation_id', id)
      .order('created_at', { ascending: false }).limit(10);
    await save('user', text);
    const finish = async (reply: string, emergency: boolean) => {
      await save('assistant', reply, emergency); // the emergency card stays in history
      res.status(200).json({ conversationId: id, reply, emergency });
    };

    // A local hit returns fixed text with no model call: we do not assess further.
    const kind = detectEmergency(text);
    if (kind) return await finish(emergencyText(kind), true);

    const input = await judge('user', text);
    if (input.emergency) return await finish(emergencyText(null), true);
    if (input.unsafe) return await finish(BLOCKED, false);

    const model = detailed ? process.env.GROQ_CHAT_MODEL_PRO! : process.env.GROQ_CHAT_MODEL!;
    const raw = await groq(model, [{ role: 'system', content: SYSTEM }, ...(past ?? []).reverse(), { role: 'user', content: text }],
      { response_format: { type: 'json_object' } });
    const out = JSON.parse(raw);
    if (out.emergency === true) return await finish(emergencyText(null), true);
    const output = await judge('assistant', String(out.reply));
    if (output.emergency) return await finish(emergencyText(null), true);
    await finish(output.unsafe ? BLOCKED : String(out.reply), false);
  } catch {
    res.status(502).json({ error: "Pulsa couldn't reply. Please try again. In an emergency, call 112." });
  }
}
