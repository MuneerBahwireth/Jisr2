// Multi-layer anti-paste protection against desktop clipboard, OS clipboard managers (Win+V),
// and mobile keyboard clipboard bars that bypass standard `paste` events.

export const BLOCKED_INPUT_TYPES = new Set([
  'insertFromPaste',
  'insertFromDrop',
  'insertFromYank',
  'insertFromPasteAsQuotation',
]);

export const BURST_INSERT_THRESHOLD = 10;

/**
 * Allows Enter + auto-indentation or pure spaces/tabs indentation without false positives.
 */
export function isAutoIndentOnly(text) {
  if (typeof text !== 'string' || text.length === 0) return true;
  return /^[\r\n]*[ \t]*$/.test(text);
}

/**
 * Computes the newly inserted substring between previous and next textarea values.
 * Returns '' for Backspace / Delete / selection removals.
 */
export function extractInsertedText(prevValue = '', nextValue = '') {
  if (nextValue === prevValue) return '';

  let start = 0;
  const minLen = Math.min(prevValue.length, nextValue.length);
  while (start < minLen && prevValue.charCodeAt(start) === nextValue.charCodeAt(start)) {
    start++;
  }

  let prevEnd = prevValue.length;
  let nextEnd = nextValue.length;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prevValue.charCodeAt(prevEnd - 1) === nextValue.charCodeAt(nextEnd - 1)
  ) {
    prevEnd--;
    nextEnd--;
  }

  return nextValue.slice(start, nextEnd);
}

/**
 * Evaluates a native `beforeinput` InputEvent.
 * Blocks paste/drop/yank inputTypes and sudden multi-character bursts (>10 chars).
 */
export function checkBeforeInput(event, { isComposing = false } = {}) {
  const inputType = event?.inputType || '';
  if (BLOCKED_INPUT_TYPES.has(inputType)) {
    return { blocked: true, reason: 'inputType' };
  }

  if (isComposing || event?.isComposing) {
    return { blocked: false };
  }

  const data = typeof event?.data === 'string' ? event.data : '';
  if (data.length > BURST_INSERT_THRESHOLD && !isAutoIndentOnly(data)) {
    return { blocked: true, reason: 'burst' };
  }

  return { blocked: false };
}

/**
 * Fallback burst-insertion guard in `onChange` for mobile keyboards that skip `beforeinput.data`.
 * Smoothly permits normal Arabic/English typing, IME composition, Backspace/Delete, and Enter/Tab.
 */
export function checkBurstInsertion(prevValue, nextValue, { isComposing = false } = {}) {
  if (isComposing) return { blocked: false };

  const inserted = extractInsertedText(prevValue, nextValue);
  if (inserted.length > BURST_INSERT_THRESHOLD && !isAutoIndentOnly(inserted)) {
    return { blocked: true, reason: 'burst', insertedLength: inserted.length };
  }

  return { blocked: false };
}
