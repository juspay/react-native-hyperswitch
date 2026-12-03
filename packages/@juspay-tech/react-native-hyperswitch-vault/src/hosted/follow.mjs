/*
 * Passes a detached form's events on to its root.
 *
 * WHY THE REPLAY. The form's Host is a child of the root's form component, so React runs the Host's
 * effects first, and the Host makes its first `change` there: before the parent's effect has
 * subscribed. That change would be lost, and the merchant's onChange would stay silent until the
 * next keystroke. The form keeps its newest card-free snapshot (getState), so it is sent once right
 * after subscribing. `ready` needs no replay: the fields announce it from their own roots, which
 * start later.
 */
export function followForm(form, { onReady, onChange }) {
  const offReady = form.on('ready', onReady);
  const offChange = form.on('change', onChange);
  const latest = form.getState();
  if (latest !== null && latest !== undefined) onChange(latest);
  return () => {
    offReady();
    offChange();
  };
}
