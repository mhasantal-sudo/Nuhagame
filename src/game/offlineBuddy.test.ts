import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayfulBengaliReply } from './offlineBuddy.js';
import type { BuddyGameContext } from './talkingBuddy.js';

const baseCtx: BuddyGameContext = {
  placeName: 'ঝোপখালী',
  isNanaBari: true,
  lives: 3,
  coins: 42,
  groundKind: 'highway',
};

test('buildPlayfulBengaliReply handles empty speech safely', () => {
  const res = buildPlayfulBengaliReply('   ', baseCtx);
  assert.ok(res.reply.includes('আবার বলো'));
  assert.equal(res.mood, 'happy');
});

test('buildPlayfulBengaliReply responds to Bengali greetings warmly', () => {
  const res = buildPlayfulBengaliReply('হ্যালো বন্ধু কেমন আছো', baseCtx);
  assert.ok(res.reply.includes('ঝোপখালী'));
  assert.ok(res.reply.includes('নানাবাড়ি'));
});

test('buildPlayfulBengaliReply reacts playfully to Ammu and Nana Bari', () => {
  const ammu = buildPlayfulBengaliReply('আম্মু আসছে', baseCtx);
  assert.ok(ammu.reply.includes('আম্মু'));
  assert.equal(ammu.mood, 'excited');

  const nana = buildPlayfulBengaliReply('নানাবাড়ি যাবো', baseCtx);
  assert.ok(nana.reply.includes('নানাবাড়ি'));
});

test('buildPlayfulBengaliReply echoes arbitrary custom Bengali sentences like Talking Tom', () => {
  const custom = 'আকাশে অনেক বড় মেঘ আছে';
  const res = buildPlayfulBengaliReply(custom, baseCtx);
  assert.ok(res.reply.includes(custom));
});

test('buildPlayfulBengaliReply cites current coin count for game/jump words', () => {
  const res = buildPlayfulBengaliReply('আমি অনেক জোরে লাফ দিবো', baseCtx);
  assert.ok(res.reply.includes('42'));
});
