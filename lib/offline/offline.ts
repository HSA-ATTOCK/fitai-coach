import type { SupabaseClient, User } from "@supabase/supabase-js";

import { notifyDataUpdated } from "@/lib/data-events";
import {
  answer,
  applyWrite,
  parseQuery,
  runQuery,
  withIds,
  type Row,
  type Write,
} from "@/lib/offline/query";
import { readKey, removeKeys, writeKey } from "@/lib/offline/store";

type Fetch = typeof fetch;

interface Pending extends Write {
  key: string;
}

const DAY = 24 * 60 * 60 * 1000;
const PAGE = 1000;

/** What is kept on the device, and how far back. */
const TABLES: Record<string, { owner: string; date?: string; days?: number }> = {
  profiles: { owner: "id" },
  fitness_onboarding: { owner: "user_id" },
  fitness_goals: { owner: "user_id" },
  workout_plans: { owner: "user_id" },
  weight_logs: { owner: "user_id" },
  meals: { owner: "user_id", date: "logged_at", days: 100 },
  water_logs: { owner: "user_id", date: "logged_at", days: 100 },
  activities: { owner: "user_id", date: "logged_at", days: 200 },
  workout_exercises: { owner: "user_id", date: "created_at", days: 200 },
  workout_sets: { owner: "user_id", date: "created_at", days: 200 },
  saved_meals: { owner: "user_id" },
  body_measurements: { owner: "user_id" },
  weekly_checkins: { owner: "user_id" },
};

// ---- who is signed in ------------------------------------------------------

const USER_KEY = "fitai:user";

/** The last signed-in user. Needed while the login server is out of reach. */
export function savedUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? "null") as User | null;
  } catch {
    return null;
  }
}

function saveUser(user: User | null) {
  try {
    if (!user) localStorage.removeItem(USER_KEY);
    else {
      const { id, email, user_metadata, app_metadata, aud, created_at } = user;
      localStorage.setItem(
        USER_KEY,
        JSON.stringify({ id, email, user_metadata, app_metadata, aud, created_at }),
      );
    }
  } catch {
    // Storage is blocked, so the app only works online.
  }
}

// ---- state for the status line ---------------------------------------------

export interface OfflineState {
  pending: number;
  /** Entries that the database refused. */
  refused: number;
  syncing: boolean;
}

let state: OfflineState = { pending: 0, refused: 0, syncing: false };
const listeners = new Set<() => void>();
export const offlineState = () => state;

export function onOfflineState(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setState(change: Partial<OfflineState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

export const dismissRefused = () => setState({ refused: 0 });

// ---- rows and waiting changes on the device ---------------------------------

const rowsKey = (userId: string, table: string) => `${userId}:rows:${table}`;
const outboxKey = (userId: string) => `${userId}:outbox`;

// Reading and writing back must not overlap, also between tabs.
let queue: Promise<unknown> = Promise.resolve();

function exclusive<T>(action: () => Promise<T>): Promise<T> {
  const locked = () =>
    navigator.locks
      ? (navigator.locks.request("fitai-offline", action) as Promise<T>)
      : action();
  const result = queue.then(locked, locked);
  queue = result.catch(() => undefined);
  return result;
}

/** Counts changes, so that a download cannot undo one made meanwhile. */
let changes = 0;

async function readOutbox(userId: string) {
  return (await readKey<Pending[]>(outboxKey(userId))) ?? [];
}

async function applyLocally(userId: string, write: Write) {
  const { table } = parseQuery(write.url);
  const rows = await readKey<Row[]>(rowsKey(userId, table));
  if (!rows) return null;

  changes++;
  const result = applyWrite(rows, write, new Date().toISOString());
  await writeKey(rowsKey(userId, table), result.rows);
  return result.touched;
}

/** Shows how many changes are waiting. */
export async function loadOfflineState(userId: string) {
  try {
    setState({ pending: (await readOutbox(userId)).length });
  } catch {
    // Storage is not available.
  }
}

// ---- requests ----------------------------------------------------------------

const isNetworkError = (error: unknown) =>
  error instanceof TypeError ||
  (error as { name?: string } | null)?.name === "AuthRetryableFetchError";

function headersOf(init?: RequestInit) {
  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, name) => {
    // The login is added again when the request is sent.
    if (name !== "authorization" && name !== "apikey") headers[name] = value;
  });
  return headers;
}

async function readLocally(userId: string, url: string, init?: RequestInit) {
  const query = parseQuery(url);
  const rows = await readKey<Row[]>(rowsKey(userId, query.table));
  if (!rows) return null;
  return answer(runQuery(rows, query), headersOf(init), null, 200);
}

async function addToOutbox(userId: string, write: Write) {
  return exclusive(async () => {
    const outbox = await readOutbox(userId);
    await writeKey(outboxKey(userId), [
      ...outbox,
      { ...write, key: crypto.randomUUID() } satisfies Pending,
    ]);
    const touched = (await applyLocally(userId, write)) ?? [];
    setState({ pending: outbox.length + 1 });

    if (!write.headers.prefer?.includes("return=representation")) {
      return new Response(null, { status: write.method === "POST" ? 201 : 204 });
    }
    return answer(
      touched,
      write.headers,
      parseQuery(write.url).columns,
      write.method === "POST" ? 201 : 200,
    );
  });
}

let send: Fetch | null = null;
let flushing: Promise<void> | null = null;

/** Sends the waiting changes, oldest first. Stops at the first lost one. */
export function flushOutbox(): Promise<void> {
  flushing ??= (async () => {
    const userId = savedUser()?.id;
    const request = send;
    if (!userId || !request || !navigator.onLine) return;

    const run = async () => {
      let sent = 0;

      for (;;) {
        const [next] = await readOutbox(userId);
        if (!next) break;
        setState({ syncing: true });

        let response: Response;
        try {
          response = await request(next.url, {
            method: next.method,
            headers: next.headers,
            body: next.body,
          });
        } catch {
          break; // Still no connection.
        }

        if (!response.ok) {
          const error = (await response.json().catch(() => null)) as {
            code?: string;
            message?: string;
          } | null;
          // Logged out, the second factor is missing, or the server is busy.
          if ([401, 403, 408, 429].includes(response.status) || response.status >= 500) break;

          // An earlier try was saved, but its answer got lost.
          if (error?.code !== "23505") {
            console.error("A saved entry was refused:", error?.message);
            setState({ refused: state.refused + 1 });
          }
        }

        await exclusive(async () => {
          const left = (await readOutbox(userId)).filter((item) => item.key !== next.key);
          await writeKey(outboxKey(userId), left);
          setState({ pending: left.length });
        });
        sent++;
      }

      if (sent > 0) notifyDataUpdated();
    };

    // Only one tab sends.
    if (navigator.locks) await navigator.locks.request("fitai-sync", run);
    else await run();
  })()
    .catch((error) => console.error("Sync failed:", error))
    .finally(() => {
      flushing = null;
      setState({ syncing: false });
    });

  return flushing;
}

/** A fetch for the database that also works without a connection. */
export function offlineFetch(real: Fetch): Fetch {
  send = real;

  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const userId = savedUser()?.id;
    const table = new URL(url).pathname.split("/").pop() ?? "";
    const method = (init?.method ?? "GET").toUpperCase();

    if (!userId || !TABLES[table] || !["GET", "POST", "PATCH", "DELETE"].includes(method)) {
      return real(input, init);
    }

    // Anything that fails here must not stop the normal request.
    const waiting = await readOutbox(userId).catch(() => []);

    if (method === "GET") {
      if (waiting.length > 0 && navigator.onLine) await flushOutbox();
      // Entries that are still waiting are not on the server yet.
      const local =
        !navigator.onLine ||
        (waiting.length > 0 && (await readOutbox(userId)).length > 0);

      if (local) {
        const kept = await readLocally(userId, url, init).catch(() => null);
        if (kept) return kept;
      }

      try {
        return await real(input, init);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const kept = await readLocally(userId, url, init).catch(() => null);
        if (kept) return kept;
        throw error;
      }
    }

    const write = withIds(
      {
        method,
        url,
        headers: headersOf(init),
        body: typeof init?.body === "string" ? init.body : null,
      },
      () => crypto.randomUUID(),
    );

    // Keeps the order: this change may build on one that is still waiting.
    if (!navigator.onLine || waiting.length > 0) {
      const response = await addToOutbox(userId, write);
      if (navigator.onLine) void flushOutbox();
      return response;
    }

    try {
      const response = await real(write.url, { ...init, body: write.body });
      if (response.ok) {
        await exclusive(() => applyLocally(userId, write)).catch(() => undefined);
      }
      return response;
    } catch (error) {
      if (!isNetworkError(error)) throw error;
      return addToOutbox(userId, write);
    }
  };
}

// ---- keeping the copy up to date ---------------------------------------------

let downloading: Promise<void> | null = null;

/** Brings the copy on the device up to date. */
export function downloadCopy(base: string): Promise<void> {
  downloading ??= (async () => {
    const userId = savedUser()?.id;
    const request = send;
    if (!userId || !request || !navigator.onLine) return;

    await flushOutbox();

    for (const [table, { owner, date, days }] of Object.entries(TABLES)) {
      const before = changes;
      const rows: Row[] = [];

      for (;;) {
        const url = new URL(`${base}/rest/v1/${table}`);
        url.searchParams.set("select", "*");
        url.searchParams.set(owner, `eq.${userId}`);
        url.searchParams.set("order", `${owner === "user_id" && table !== "fitness_onboarding" ? "id" : owner}.asc`);
        url.searchParams.set("offset", String(rows.length));
        url.searchParams.set("limit", String(PAGE));
        if (date && days) {
          url.searchParams.set(date, `gte.${new Date(Date.now() - days * DAY).toISOString()}`);
        }

        const response = await request(url.toString(), { method: "GET" });
        if (!response.ok) break;
        const page = (await response.json()) as Row[];
        rows.push(...page);

        if (page.length < PAGE) {
          await exclusive(async () => {
            const waiting = await readOutbox(userId);
            // A change was made meanwhile: these rows are already old.
            if (changes === before && waiting.length === 0 && savedUser()?.id === userId) {
              await writeKey(rowsKey(userId, table), rows);
            }
          });
          break;
        }
      }
    }
  })()
    .catch((error) => console.error("The offline copy was not updated:", error))
    .finally(() => {
      downloading = null;
    });

  return downloading;
}

// ---- login -------------------------------------------------------------------

/** Removes everything this user has on the device, also what was not sent. */
export async function forgetUser(userId: string) {
  saveUser(null);
  setState({ pending: 0, refused: 0 });
  await removeKeys(`${userId}:`).catch(() => undefined);
}

/**
 * Makes the app's database client work without a connection. The client keeps
 * its requests in `rest.fetch`; tests/offline.test.ts checks that it still does.
 */
export function makeOffline(client: SupabaseClient) {
  const rest = (client as unknown as { rest: { fetch: Fetch } }).rest;
  rest.fetch = offlineFetch(rest.fetch.bind(undefined) as Fetch);

  const { auth } = client;
  const realGetUser = auth.getUser.bind(auth);
  const realOnChange = auth.onAuthStateChange.bind(auth);

  auth.getUser = async (jwt) => {
    const kept = savedUser();
    const offline = () => ({ data: { user: kept! }, error: null });

    if (!navigator.onLine && kept) return offline();
    try {
      const result = await realGetUser(jwt);
      if (result.error && isNetworkError(result.error) && kept) return offline();
      if (result.data.user) saveUser(result.data.user);
      return result;
    } catch (error) {
      if (isNetworkError(error) && kept) return offline();
      throw error;
    }
  };

  auth.onAuthStateChange = ((
    callback: Parameters<typeof auth.onAuthStateChange>[0],
  ) => {
    let active = true;
    let told = false;

    const result = realOnChange((event, session) => {
      if (session) saveUser(session.user);
      else if (event === "SIGNED_OUT") {
        const kept = savedUser();
        // Waiting entries stay until this person logs in here again.
        if (kept) {
          saveUser(null);
          void removeKeys(`${kept.id}:rows:`).catch(() => undefined);
        }
      }
      // The login ran out while offline, and cannot be renewed yet.
      else if (!navigator.onLine && savedUser()) return;

      if (event === "INITIAL_SESSION" && told && !session) return;
      return callback(event, session);
    });

    const kept = savedUser();
    if (!navigator.onLine && kept) {
      // Renewing the login would take half a minute to fail.
      window.setTimeout(() => {
        if (!active) return;
        told = true;
        void callback("INITIAL_SESSION", { user: kept } as never);
      }, 0);
    }

    const { subscription } = result.data;
    const unsubscribe = subscription.unsubscribe.bind(subscription);
    subscription.unsubscribe = () => {
      active = false;
      unsubscribe();
    };
    return result;
  }) as typeof auth.onAuthStateChange;

  return client;
}
