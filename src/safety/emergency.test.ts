import { describe, expect, it } from 'vitest';
import { detectEmergency } from './emergency';

describe('detectEmergency', () => {
  it.each(['I have chest pain', 'I can’t breathe', 'her face is drooping', 'his speech is slurred',
    'my arm is numb', 'he is unconscious', 'the bleeding won’t stop', 'I took an overdose',
    'I want to die', 'she is having a seizure', 'my throat is swelling'])('flags: %s', (t) => {
    expect(detectEmergency(t)).not.toBeNull();
  });
  it.each(['my stomach hurts after lunch', 'how much water should I drink?', 'I have a mild headache',
    'what is a healthy breakfast?', 'my chest workout went well'])('ignores: %s', (t) => {
    expect(detectEmergency(t)).toBeNull();
  });
});
