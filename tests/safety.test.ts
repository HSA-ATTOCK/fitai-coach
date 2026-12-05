import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

import { passwordLeaked } from "@/lib/leaked-password";
import { reportClientError } from "@/lib/report-client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("leaked password check", () => {
  const hash = (text: string) => createHash("sha1").update(text).digest("hex").toUpperCase();

  it("sends only the first 5 characters of the hash", async () => {
    const fetch = vi.fn(async () => new Response("00000000000000000000000000000000000:3\r\n"));
    vi.stubGlobal("fetch", fetch);

    expect(await passwordLeaked("a secret")).toBe(false);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${hash("a secret").slice(0, 5)}`);
    expect(url).not.toContain("secret");
    expect(new Headers(init.headers).get("Add-Padding")).toBe("true");
  });

  it("finds a leaked password, and ignores padding lines with a count of 0", async () => {
    const rest = hash("password123").slice(5);
    vi.stubGlobal("fetch", async () => new Response(`ABC:1\r\n${rest}:2266677\r\n`));
    expect(await passwordLeaked("password123")).toBe(true);

    vi.stubGlobal("fetch", async () => new Response(`${rest}:0\r\n`));
    expect(await passwordLeaked("password123")).toBe(false);
  });

  it("never blocks when the list cannot be reached", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await passwordLeaked("anything")).toBeNull();
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    expect(await passwordLeaked("anything")).toBeNull();
  });
});

describe("browser error reports", () => {
  function setup() {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("window", { location: { pathname: "/dashboard", search: "?token=x" } });
    return fetch;
  }

  it("sends the error with the page, once", () => {
    const fetch = setup();
    reportClientError(new Error("Cannot read x of undefined"), "page");
    reportClientError(new Error("Cannot read x of undefined"), "page");

    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ source: "page", message: "Cannot read x of undefined", url: "/dashboard" });
    expect(body.stack).toContain("Cannot read x");
  });

  it.each([
    new TypeError("Failed to fetch"),
    new Error("ResizeObserver loop completed with undelivered notifications."),
    "Script error.",
    Object.assign(new Error("x"), { stack: "at chrome-extension://abc/inject.js" }),
  ])("leaves out noise: %s", (error) => {
    const fetch = setup();
    reportClientError(error);
    expect(fetch).not.toHaveBeenCalled();
  });
});
