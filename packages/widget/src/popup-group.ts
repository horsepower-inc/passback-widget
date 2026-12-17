/**
 * The palette shows at most one popup at a time. A popup registers with the palette bar and announces when it opens;
 * every other registered popup closes. The signal is a DOM event on the bar, so popups built in separate chunks share it.
 */
const EVENT = 'pb-popup-open';

/** Registers a popup under `id`: `close` runs when another popup opens. Returns the unregister function. */
export function joinPopupGroup(bar: HTMLElement, id: string, close: () => void): () => void {
  const onOpen = (event: Event): void => {
    if ((event as CustomEvent<string>).detail !== id) close();
  };
  bar.addEventListener(EVENT, onOpen);
  return () => bar.removeEventListener(EVENT, onOpen);
}

/** Tells the palette that the popup `id` is opening, so the others close. */
export function announcePopup(bar: HTMLElement, id: string): void {
  bar.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}
