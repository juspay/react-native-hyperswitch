/*
 * Settings text from native code, read the same way wherever it arrives: in a root's props
 * (roots.mjs) and in a tokenize command (commands.mjs).
 *
 * The listed keys of a JSON object, or null when the text is not one. EVERY listed key is present
 * in the result, `undefined` when native did not send it: handed to update(), that returns a
 * setting the merchant removed to its default.
 */
export function readSettings(text, names) {
  let parsed;
  try {
    parsed = typeof text === 'string' && text !== '' ? JSON.parse(text) : {};
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const out = {};
  for (const name of names) out[name] = parsed[name];
  return out;
}
