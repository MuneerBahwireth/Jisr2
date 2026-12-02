import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkBeforeInput,
  checkBurstInsertion,
  extractInsertedText,
  isAutoIndentOnly,
} from '../../frontend/src/utils/antiPaste.js';

test('checkBeforeInput blocks all paste, drop, yank, and quotation paste inputTypes', () => {
  for (const inputType of [
    'insertFromPaste',
    'insertFromDrop',
    'insertFromYank',
    'insertFromPasteAsQuotation',
  ]) {
    assert.equal(checkBeforeInput({ inputType }).blocked, true);
  }
});

test('checkBeforeInput blocks clipboard burst >10 chars but permits normal typing and auto-indent', () => {
  assert.equal(
    checkBeforeInput({ inputType: 'insertText', data: 'function copiedFromClipboard() {}' }).blocked,
    true
  );
  assert.equal(checkBeforeInput({ inputType: 'insertText', data: 'أ' }).blocked, false);
  assert.equal(checkBeforeInput({ inputType: 'insertText', data: '\n            ' }).blocked, false);
  assert.equal(
    checkBeforeInput(
      { inputType: 'insertCompositionText', data: 'كتابة عربية مركبة طويلة' },
      { isComposing: true }
    ).blocked,
    false
  );
});

test('checkBurstInsertion catches mobile keyboard clipboard bursts without false positives on normal editing', () => {
  const prev = 'function test() {\n  return 1;\n}';

  // Normal single char / Arabic word typing
  assert.equal(checkBurstInsertion(prev, prev + 'a').blocked, false);
  assert.equal(checkBurstInsertion(prev, prev + 'مرحبا').blocked, false);

  // Backspace / Delete / Cut (length decreases -> inserted === '')
  assert.equal(extractInsertedText(prev, 'function test() {}'), '');
  assert.equal(checkBurstInsertion(prev, 'function test() {}').blocked, false);

  // Enter + deep auto-indentation (16 spaces)
  assert.equal(isAutoIndentOnly('\n                '), true);
  assert.equal(checkBurstInsertion(prev, prev + '\n                ').blocked, false);

  // Sudden mobile clipboard insertion (>10 non-whitespace chars)
  const withPaste = prev + '\nconst stolen = arr.map(x => x * 2);';
  const res = checkBurstInsertion(prev, withPaste);
  assert.equal(res.blocked, true);
  assert.equal(res.reason, 'burst');

  // IME composition allowed
  assert.equal(checkBurstInsertion(prev, withPaste, { isComposing: true }).blocked, false);
});
