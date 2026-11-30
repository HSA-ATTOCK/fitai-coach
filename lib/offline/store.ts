/** A small key-value store in the browser's own database. */
const NAME = "fitai-offline";
let opened: Promise<IDBDatabase> | null = null;

function open() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("kv");
    request.onsuccess = () => {
      const db = request.result;
      // Browsers may close it, for example when they clear storage.
      db.onclose = () => (opened = null);
      db.onversionchange = () => {
        db.close();
        opened = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      opened = null;
      reject(request.error ?? new Error("Storage is not available."));
    };
  });
  return opened;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();

  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction("kv", mode);
    const request = action(transaction.objectStore("kv"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? request.error);
    transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

export const readKey = <T>(key: string) =>
  run<T | undefined>("readonly", (store) => store.get(key));

export const writeKey = (key: string, value: unknown) =>
  run("readwrite", (store) => store.put(value, key));

/** Removes every key that starts with this text. */
export const removeKeys = (prefix: string) =>
  run("readwrite", (store) =>
    store.delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`)),
  );
