import { createBrowserClient } from "@supabase/ssr";
import { describe, expect, it, vi } from "vitest";

import {
  answer,
  applyWrite,
  parseQuery,
  runQuery,
  withIds,
  type Write,
} from "@/lib/offline/query";

const client = () =>
  createBrowserClient("https://example.test", "key", {
    isSingleton: false,
    cookies: { getAll: () => [], setAll: () => {} },
  });

/** The request that the real database client makes. */
async function requestOf(
  build: (db: ReturnType<typeof client>) => PromiseLike<unknown>,
) {
  const db = client();
  const rest = (db as unknown as { rest: { fetch: typeof fetch } }).rest;
  expect(typeof rest.fetch).toBe("function");

  let seen: Write | null = null;
  rest.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, name) => (headers[name] = value));
    seen = {
      url: String(input),
      method: init?.method ?? "GET",
      headers,
      body: (init?.body as string) ?? null,
    };
    return new Response("[]", { headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;

  await build(db);
  return seen!;
}

const meals = [
  { id: "a", user_id: "u", description: "Egg, fried", calories: 120, logged_at: "2026-11-30T08:00:00+00:00" },
  { id: "b", user_id: "u", description: "Roti", calories: 90, logged_at: "2026-11-29T20:00:00+00:00" },
  { id: "c", user_id: "u", description: "Daal", calories: 1000, logged_at: "2026-11-28T08:00:00+00:00" },
];
const find = async (build: Parameters<typeof requestOf>[0]) =>
  runQuery(meals, parseQuery((await requestOf(build)).url));

describe("reading offline", () => {
  it("filters by time in any time zone, sorts and picks columns", async () => {
    expect(
      await find((db) =>
        db
          .from("meals")
          .select("id, calories")
          .eq("user_id", "u")
          .gte("logged_at", "2026-11-29T00:00:00.000Z")
          .lt("logged_at", "2026-12-01T01:00:00+05:00")
          .order("logged_at", { ascending: true }),
      ),
    ).toEqual([
      { id: "b", calories: 90 },
      { id: "a", calories: 120 },
    ]);
  });

  it("sorts numbers as numbers, and limits", async () => {
    const rows = await find((db) =>
      db.from("meals").select("id").order("calories", { ascending: false }).limit(2),
    );
    expect(rows).toEqual([{ id: "c" }, { id: "a" }]);
    expect(
      await find((db) => db.from("meals").select("id").order("id").range(1, 1)),
    ).toEqual([{ id: "b" }]);
  });

  it("understands lists with commas and quotes", async () => {
    expect(
      await find((db) =>
        db.from("meals").select("id").in("description", ["Egg, fried", "Daal", 'x"y']),
      ),
    ).toEqual([{ id: "a" }, { id: "c" }]);
    expect(await find((db) => db.from("meals").select("id").in("id", []))).toEqual([]);
  });

  it("never shows rows of another user", async () => {
    expect(await find((db) => db.from("meals").select("*").eq("user_id", "other"))).toEqual([]);
  });

  it("refuses what it does not understand", async () => {
    for (const build of [
      (db: ReturnType<typeof client>) => db.from("meals").select("id, other(name)"),
      (db: ReturnType<typeof client>) => db.from("meals").select("id").ilike("description", "%x%"),
      (db: ReturnType<typeof client>) => db.from("meals").select("id").or("id.eq.a,id.eq.b"),
    ]) {
      const { url } = await requestOf(build);
      expect(() => parseQuery(url)).toThrow("Not available offline");
    }
  });
});

describe("writing offline", () => {
  const now = "2026-11-30T10:00:00.000Z";
  let count = 0;
  const id = () => `new-${++count}`;
  const write = async (build: Parameters<typeof requestOf>[0]) =>
    applyWrite(meals, withIds(await requestOf(build), id), now);

  it("gives new rows an id that stays the same when sent again", async () => {
    const request = await requestOf((db) =>
      db.from("meals").insert([{ description: "x" }, { description: "y", id: "own" }]),
    );
    const ready = withIds(request, id);
    expect(withIds(ready, id)).toEqual(ready);

    const rows = JSON.parse(ready.body!) as { id: string }[];
    expect(rows[0].id).toMatch(/^new-/);
    expect(rows[1].id).toBe("own");
    expect(new URL(ready.url).searchParams.get("columns")).toContain('"id"');
  });

  it("adds, changes and removes rows", async () => {
    const added = await write((db) =>
      db.from("meals").insert({ user_id: "u", description: "New" }).select("id").single(),
    );
    expect(added.rows).toHaveLength(4);
    expect(added.touched[0]).toMatchObject({ description: "New", created_at: now });

    const changed = await write((db) =>
      db.from("meals").update({ calories: 5 }).eq("id", "a").eq("user_id", "u"),
    );
    expect(changed.rows[0]).toMatchObject({ id: "a", calories: 5, description: "Egg, fried" });
    expect(meals[0].calories).toBe(120);

    const removed = await write((db) => db.from("meals").delete().eq("id", "b").eq("user_id", "u"));
    expect(removed.rows.map((row) => row.id)).toEqual(["a", "c"]);
  });

  it("merges an upsert into the row that is there", async () => {
    const request = await requestOf((db) =>
      db.from("profiles").upsert({ id: "u", age: 30 }, { onConflict: "id" }),
    );
    const { rows } = applyWrite([{ id: "u", age: 25, full_name: "A" }], request, now);
    expect(rows).toEqual([{ id: "u", age: 30, full_name: "A" }]);
  });

  it("uses the user's id for the setup, which has no id of its own", async () => {
    const request = await requestOf((db) =>
      db.from("fitness_onboarding").upsert({ user_id: "u", status: "x" }),
    );
    expect(withIds(request, id)).toEqual(request);
    expect(applyWrite([{ user_id: "u", status: "y" }], request, now).rows).toHaveLength(1);
  });
});

describe("answers", () => {
  it("gives one object when the client asked for one", async () => {
    const { headers } = await requestOf((db) =>
      db.from("meals").insert({ id: "z" }).select("id").single(),
    );
    const one = answer([{ id: "z", calories: 1 }], headers, ["id"], 201);
    expect(one.status).toBe(201);
    expect(await one.json()).toEqual({ id: "z" });
    expect(answer([], headers, null, 200).status).toBe(406);
  });
});
