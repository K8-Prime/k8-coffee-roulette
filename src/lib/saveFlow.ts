/**
 * Runs an order save. On success: report it, wait `delay` ms so the check state can show, then call onSaved.
 * On failure: call onError only. onSaved and the close are never called, so the drawer stays open and the draft is kept.
 * Returns true when the save succeeded.
 */
export async function submitAndClose<T>(
  save: () => Promise<T>,
  handlers: {
    /** Called right after the server accepted the save (use it to show the check state). */
    onSucceeded?: () => void;
    /** Called after the delay: update the app state, clear the draft and close the drawer. */
    onSaved: (value: T) => void;
    /** Called when the save failed: show the error. Nothing else changes. */
    onError: (error: unknown) => void;
  },
  opts: { delay?: number; wait?: (ms: number) => Promise<void> } = {},
): Promise<boolean> {
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let value: T;
  try {
    value = await save();
  } catch (error) {
    handlers.onError(error);
    return false;
  }
  handlers.onSucceeded?.();
  await wait(opts.delay ?? 600);
  handlers.onSaved(value);
  return true;
}
