const DATA_UPDATED_EVENT = "fitai:data-updated";

/** Tell mounted views that the user's saved data changed. */
export function notifyDataUpdated() {
  window.dispatchEvent(new Event(DATA_UPDATED_EVENT));
}

/** Run a callback when saved data changes. Returns an unsubscribe function. */
export function onDataUpdated(callback: () => void) {
  window.addEventListener(DATA_UPDATED_EVENT, callback);
  return () => window.removeEventListener(DATA_UPDATED_EVENT, callback);
}
