// SAFETY LAYER 1: a local keyword check that runs before any model call, in the browser
// and again on the server. No network, so it still works when Groq is down.
// It errs towards alerting: a false alarm is far cheaper than a missed emergency.
// Negations ("no chest pain") are deliberately NOT filtered out.
const PATTERNS: [string, RegExp][] = [
  ['chest pain', /chest (is )?(pain|hurt|tight|pressure|crushing)|(pain|pressure|tightness) in (my |the |his |her )?chest|heart attack/],
  ['breathing', /(can'?t|cannot|hard to|trouble|difficulty|struggling to) breath|not breathing|short(ness)? of breath|choking/],
  ['stroke', /fac(e|ial)( is)? droop|droop\w* face|slurr(ed|ing)|(arm|leg|face)( is| went| has gone)? numb|numb (arm|leg|face)|having a stroke/],
  ['unconscious', /unconscious|passed out|not responding|unresponsive|(won'?t|not) wak(e|ing)|collapsed/],
  ['bleeding', /(severe|heavy|uncontrolled) bleeding|bleeding (heavily|a lot|badly)|(won'?t|not) stop(ping)? bleeding|bleeding (won'?t|will not) stop/],
  ['overdose', /overdos|too many (pills|tablets)|swallowed (poison|bleach)/],
  ['suicidal', /suicid|kill(ing)? myself|end(ing)? my life|want(ed)? to die|don'?t want to (live|be alive)|(harm|hurt)(ing)? myself/],
  ['seizure', /seizure|convuls|having a fit/],
  ['allergy', /anaphyla|(severe|serious) allergic|(throat|tongue|lips?)( is| are)? (swelling|swollen|closing)/],
];

/** Returns the matched category, or null when nothing matches. */
export function detectEmergency(text: string): string | null {
  const t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  return PATTERNS.find(([, re]) => re.test(t))?.[0] ?? null;
}

export function emergencyText(kind: string | null): string {
  const base = 'This may be an emergency. Contact emergency services now: call 112. Do not wait for advice from this app.';
  return kind === 'suicidal'
    ? base + ' You can also call Tele-MANAS (India) on 14416. If you can, ask someone to stay with you.'
    : base;
}
