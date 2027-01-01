import test from 'node:test';
import assert from 'node:assert/strict';
import { moderateMessageText, normalizeForModeration } from '../src/main.js';

test('normalizes common Unicode lookalikes and obfuscation', () => {
  assert.equal(normalizeForModeration('dоn’t tell your parents'), 'don t tell your parents');
});

test('blocks explicit sexual solicitation', () => {
  assert.equal(moderateMessageText('send me nudes').decision, 'block');
});

test('flags grooming-style secrecy and personal information requests', () => {
  assert.equal(moderateMessageText("don't tell your parents, keep this secret").category, 'grooming');
  assert.equal(moderateMessageText('send me your address').decision, 'flag');
});

test('blocks direct bullying and threats', () => {
  assert.equal(moderateMessageText('you are worthless').decision, 'block');
  assert.equal(moderateMessageText('I will hurt you').decision, 'block');
});

test('allows ordinary harmless conversation', () => {
  assert.equal(moderateMessageText('Want to play football after school?').decision, 'allow');
});
