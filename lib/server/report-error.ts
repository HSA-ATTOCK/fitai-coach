import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

export interface ErrorReport {
  /** Where it happened, such as "page", "server" or "api/chat". */
  source: string;
  message: string;
  stack?: string | null;
  url?: string | null;
  userAgent?: string | null;
}

const clip = (text: string | null | undefined, size: number) =>
  text ? String(text).slice(0, size) : null;

export function errorText(error: unknown) {
  if (error instanceof Error) return { message: error.message, stack: error.stack ?? null };
  if (error && typeof error === "object" && "message" in error) {
    return { message: String((error as { message: unknown }).message), stack: null };
  }
  return { message: String(error), stack: null };
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);

/** Emails the owner. Does nothing until the SMTP settings are filled in. */
async function emailOwner(report: ErrorReport, user: User | null) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, ERROR_EMAIL_TO } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !ERROR_EMAIL_TO) return;

  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
  });

  const who = user ? `${user.email ?? "no email"} (${user.id})` : "Not logged in";
  const rows: [string, string][] = [
    ["When", new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC"],
    ["Where", report.source],
    ["Page", report.url ?? "Unknown"],
    ["User", who],
    ["Name", String(user?.user_metadata?.full_name ?? "")],
    ["Device", report.userAgent ?? "Unknown"],
  ];

  await transport.sendMail({
    from: `"FitAI Coach errors" <${SMTP_USER}>`,
    to: ERROR_EMAIL_TO,
    subject: `FitAI error: ${report.message.replace(/\s+/g, " ").slice(0, 90)}`,
    text: `${report.message}\n\n${rows.map(([key, value]) => `${key}: ${value}`).join("\n")}\n\n${report.stack ?? ""}\n\nThe same error is emailed at most once an hour. Every one is saved in Supabase: Table Editor, schema "private", table "error_reports".`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:14px;color:#16201a">
<h2 style="font-size:18px;margin:0 0 12px">${escape(report.message)}</h2>
<table style="border-collapse:collapse">${rows
      .map(([key, value]) => `<tr><td style="padding:4px 12px 4px 0;color:#5b655d;vertical-align:top">${key}</td><td style="padding:4px 0">${escape(value)}</td></tr>`)
      .join("")}</table>
${report.stack ? `<pre style="margin-top:16px;padding:12px;background:#f3f6f1;border-radius:8px;font-size:12px;white-space:pre-wrap">${escape(report.stack)}</pre>` : ""}
<p style="color:#5b655d;font-size:12px">The same error is emailed at most once an hour. Every one is saved in Supabase: Table Editor, schema "private", table "error_reports".</p></div>`,
  });
}

/**
 * Saves an error in the database and, when it is new, emails the owner.
 * Never throws: a broken report must not break the page that sent it.
 */
export async function reportError(
  supabase: SupabaseClient,
  report: ErrorReport,
  user: User | null = null,
) {
  try {
    const clean: ErrorReport = {
      source: clip(report.source, 40) ?? "unknown",
      message: clip(report.message, 1000) ?? "No message",
      stack: clip(report.stack, 4000),
      url: clip(report.url, 500),
      userAgent: clip(report.userAgent, 300),
    };

    const { data: send, error } = await supabase.rpc("report_error", {
      source: clean.source,
      message: clean.message,
      stack: clean.stack,
      url: clean.url,
      user_agent: clean.userAgent,
    });
    if (error) console.error("Error report not saved:", error.message);

    if (send === true) await emailOwner(clean, user);
  } catch (failure) {
    console.error("Error report failed:", failure);
  }
}
