/*
 * What the merchant's engine sends to the vault's own engine: a form's settings and a field's
 * settings, as JSON text. Only data crosses. Callbacks stay here; the wrappers call them when the
 * matching event comes back.
 *
 * No React Native import: `flatten` (StyleSheet.flatten) is passed in, so this file can be tested
 * alone.
 */
import { SETTINGS } from '../detachedSettings.mjs';
import { FIELD_SETTINGS } from '../hosted/protocol.mjs';
import { tokenizationFailedMessage, tokenizeFailedWith, unknownOutcomeMessage } from '../VaultResult.bs.js';

/* A save native refused because the form's settings changed while it waited (tokenizeResultOf): the
   same situation, and words, as a save the hosted form refuses for it (commitGate.mjs). */
export { settingsChangedMessage } from '../commitGate.mjs';
import { settingsChangedMessage } from '../commitGate.mjs';

/* undefined is dropped by JSON.stringify, which is what "not given" should be on the other side. */
const pick = (source, names) => {
  const out = {};
  for (const name of names) out[name] = source[name];
  return out;
};

/* Every data prop of <CardForm>, as the hosted form root reads it. */
export const formSettings = (props) => JSON.stringify(pick(props, SETTINGS));

/*
 * The keys of a field's `styles.root` that say where the field sits in the MERCHANT's layout. They
 * go on the native view, which is the thing in that layout. Everything else in `root` (padding,
 * background, border) describes the field's own box and goes inside with the other styles.
 */
const PLACEMENT = new Set([
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'alignSelf',
  'width',
  'minWidth',
  'maxWidth',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginStart',
  'marginEnd',
  'marginHorizontal',
  'marginVertical',
  'position',
  'top',
  'bottom',
  'left',
  'right',
  'start',
  'end',
  'zIndex',
  'display',
]);

/*
 * A field's settings as JSON text, and the placement styles for its native view.
 * Styles are flattened to plain objects first: a registered or nested style cannot cross as it is.
 */
/* One side of a box style, as React Native resolves it: the side, then start/end, then the axis, then all. */
const side = (style, keys) => {
  for (const key of keys) {
    const value = style?.[key];
    if (typeof value === 'number') return value;
  }
  return 0;
};
const horizontal = (style, prefix, suffix = '') =>
  side(style, [`${prefix}Left${suffix}`, `${prefix}Start${suffix}`, ...(suffix ? [] : [`${prefix}Horizontal`]), `${prefix}${suffix}`]) +
  side(style, [`${prefix}Right${suffix}`, `${prefix}End${suffix}`, ...(suffix ? [] : [`${prefix}Horizontal`]), `${prefix}${suffix}`]);

/*
 * The width the plain field's outer view would take when nothing outside gives it one.
 *
 * On the plain path the field's outer view (styles.root) has no width of its own: in a column it
 * stretches, and in a row it shrinks to its content. The native view cannot shrink to content (its
 * content is in another engine), so it fills by default. That is right in a column and wrong when
 * the field sits straight in a row: a CVC box given `styles.container.width` next to a flex: 1
 * selector would take the whole row. So when the box has a fixed width and the root has none, the
 * native view takes the width the plain outer view would have: the box, its horizontal margins,
 * and the root's horizontal padding and border.
 */
const contentWidth = (styles) => {
  const box = styles.container;
  if (typeof box?.width !== 'number') return undefined;
  const root = styles.root;
  if (root && ('width' in root || 'flex' in root || 'flexGrow' in root || 'flexBasis' in root)) return undefined;
  return box.width + horizontal(box, 'margin') + horizontal(root, 'padding') + horizontal(root, 'border', 'Width');
};

export function fieldOut(props, flatten) {
  const settings = pick(props, FIELD_SETTINGS);
  const placement = {};

  if (props.styles && typeof props.styles === 'object') {
    const styles = {};
    for (const part of Object.keys(props.styles)) styles[part] = flatten(props.styles[part]) ?? undefined;
    if (styles.root) {
      const inside = {};
      for (const key of Object.keys(styles.root)) {
        (PLACEMENT.has(key) ? placement : inside)[key] = styles.root[key];
      }
      styles.root = inside;
    }
    if (placement.width === undefined) {
      const width = contentWidth({ ...styles, root: styles.root && { ...styles.root, ...placement } });
      if (width !== undefined) placement.width = width;
    }
    settings.styles = styles;
  }

  return { settings: JSON.stringify(settings), placement };
}

/* The text of an event or a result, read back. Never throws: unreadable text is an empty object. */
export function read(text) {
  try {
    const value = typeof text === 'string' ? JSON.parse(text) : null;
    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
}

/*
 * The answer to a tokenize command, as the vault's public result. The hosted bundle already shaped
 * `result`. With no result from the bundle (`ok: false`):
 *   - `delivered`: the command HAD reached the vault's engine (it timed out, the form closed, the
 *     engine stopped). The card may already be saved, so this is an unknown outcome, the answer the
 *     plain <CardForm> gives when its request is cut off. Never "failed".
 *   - `settingsChanged`: native refused, without sending, a save it had queued while the form was
 *     starting, because the form's settings (its session among them) changed before the save could
 *     run (VaultForm.command). Nothing was sent; the merchant can save again.
 *   - native's own refusal (no `commandId`: only the bundle's answers carry one): the command never
 *     reached the vault's engine (the form did not start or is not open, the engine was
 *     unreachable). Nothing was sent, and this is the configuration error the form's onError
 *     reports too, so the same failure gives the merchant one answer: unsupported_configuration,
 *     with `refusedReason`, the reason the form itself reports, so the code and the message agree
 *     with onError and with every later save (native's own wording is never shown).
 *   - otherwise (the bundle's own refusal, or an answer that cannot be read) an ordinary refusal.
 * Either way the caller of tokenize() gets a result and never an exception.
 */
export function tokenizeResultOf(text, refusedReason) {
  const answer = read(text);
  if (answer.ok === true && typeof answer.result === 'object' && answer.result !== null) return answer.result;
  if (answer.delivered === true) return tokenizeFailedWith('unknown_outcome', unknownOutcomeMessage);
  if (answer.ok === false && answer.settingsChanged === true) {
    return tokenizeFailedWith('tokenization_failed', settingsChangedMessage);
  }
  const message =
    typeof answer.message === 'string' && answer.message !== '' ? answer.message : tokenizationFailedMessage;
  if (answer.ok === false && answer.commandId === undefined) {
    return tokenizeFailedWith('unsupported_configuration', refusedReason ?? message);
  }
  return tokenizeFailedWith('tokenization_failed', message);
}
