import { describe, expect, it } from "vitest";

import { accountStatus, readAccountStatus } from "@/lib/account-status";

describe("account status", () => {
  it("reads the database's answers", () => {
    expect(readAccountStatus("ok")).toBe("ok");
    expect(readAccountStatus("unconfirmed")).toBe("unconfirmed");
    expect(readAccountStatus("none")).toBe("none");
  });

  it("treats limits, bad input and anything else as unknown", () => {
    for (const value of ["limited", "invalid", null, 1, {}]) expect(readAccountStatus(value)).toBe("unknown");
  });

  it("is unknown when the check fails", async () => {
    const failing = { rpc: async () => ({ data: null, error: { message: "down" } }) };
    const throwing = { rpc: async () => { throw new Error("offline"); } };
    const answering = { rpc: async (_name: string, args: { p_email: string }) => ({ data: args.p_email === "a@b.co" ? "ok" : "none", error: null }) };
    expect(await accountStatus(failing as never, "a@b.co")).toBe("unknown");
    expect(await accountStatus(throwing as never, "a@b.co")).toBe("unknown");
    expect(await accountStatus(answering as never, "  a@b.co ")).toBe("ok");
  });
});
