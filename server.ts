import express from 'express';
import path from 'node:path';
import chat from './api/chat.js';
import stt from './api/stt.js';
import tts from './api/tts.js';
import vision from './api/vision.js';
import subscribe from './api/push/subscribe.js';
import send from './api/push/send.js';
import reminders from './api/reminders/run.js';

// One Render web service: the API handlers plus the built React app.
// Each handler verifies the Supabase session itself.
const app = express();
app.use(express.json({ limit: '4mb' }));
for (const [route, handler] of Object.entries({ chat, stt, tts, vision, 'push/subscribe': subscribe, 'push/send': send, 'reminders/run': reminders })) {
  app.all(`/api/${route}`, (req, res) => handler(req, res).catch(() => { res.status(500).json({ error: 'Server error. Try again.' }); }));
}
const dist = path.resolve('dist');
app.use(express.static(dist));
app.use((req, res) => { if (req.path.startsWith('/api/')) res.status(404).end(); else res.sendFile(path.join(dist, 'index.html')); });
app.listen(Number(process.env.PORT) || 3000);
