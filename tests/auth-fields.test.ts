import { describe, expect, it } from "vitest";

import {
  confirmProblem,
  emailProblem,
  emailSuggestion,
  isPartialMatch,
  loginMessage,
  nameProblem,
  newPasswordProblem,
  passwordRules,
  passwordStrength,
} from "@/lib/auth-fields";

describe("emailProblem", () => {
  it.each(["a@b.co", " user.name+tag@mail.example.com ", "x_1@exa-mple.org"])(
    "accepts %s",
    (email) => expect(emailProblem(email)).toBe(""),
  );

  it.each([
    "", "abc", "abc@", "@example.com", "a@b", "a@b.", "a@b.c", "a@@b.com",
    "a b@c.com", "a@b..com", ".a@b.com", "a..b@c.com",
  ])("rejects %j", (email) => expect(emailProblem(email)).not.toBe(""));
});

it("suggests a fix for a mistyped domain only", () => {
  expect(emailSuggestion("ali@gmial.com")).toBe("ali@gmail.com");
  expect(emailSuggestion("ali@GMAIL.CON")).toBe("ali@gmail.com");
  expect(emailSuggestion("ali@ymail.com")).toBe("");
  expect(emailSuggestion("ali")).toBe("");
});

it("checks a new password", () => {
  expect(newPasswordProblem("")).toBe("Enter a password.");
  expect(newPasswordProblem("abcdefg")).toBe("Add 1 more character.");
  expect(newPasswordProblem("abc")).toBe("Add 5 more characters.");
  expect(newPasswordProblem("         ")).not.toBe("");
  expect(newPasswordProblem("abcdefgh")).toBe("");
  expect(newPasswordProblem("a".repeat(72))).toBe("");
  expect(newPasswordProblem("a".repeat(73))).not.toBe("");
  expect(newPasswordProblem("\u00e9".repeat(37))).not.toBe("");
});

it("compares the repeated password", () => {
  expect(confirmProblem("secret12", "")).not.toBe("");
  expect(confirmProblem("secret12", "secret1")).toBe("Passwords do not match.");
  expect(confirmProblem("secret12", "secret12")).toBe("");
  expect(isPartialMatch("secret12", "sec")).toBe(true);
  expect(isPartialMatch("secret12", "sex")).toBe(false);
  expect(isPartialMatch("secret12", "secret123")).toBe(false);
});

it("rates strength", () => {
  expect(passwordStrength("abc")).toBe("Weak");
  expect(passwordStrength("aaaaaaaaaaaaaaaa")).toBe("Weak");
  expect(passwordStrength("Password123!")).toBe("Weak");
  expect(passwordStrength("kitchen7")).toBe("Fair");
  expect(passwordStrength("Kitchen7")).toBe("Good");
  expect(passwordStrength("Kitchen-tablecloth7")).toBe("Strong");
  expect(passwordRules("Ab1!").map((rule) => rule.met)).toEqual([
    false, true, true, true,
  ]);
});

it("needs a name and explains login errors", () => {
  expect(nameProblem("  ")).not.toBe("");
  expect(nameProblem("Ali")).toBe("");
  expect(
    loginMessage({ code: "invalid_credentials", message: "x" }),
  ).toContain("not correct");
  expect(loginMessage({ message: "Other" })).toBe("Other");
});
