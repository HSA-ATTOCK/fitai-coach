import type { Instrumentation } from "next";

/** Server errors that nothing else caught: saved and emailed to the owner. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // The email sender needs Node.js.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const [{ createServerClient }, { errorText, reportError }] = await Promise.all([
      import("@supabase/ssr"),
      import("@/lib/server/report-error"),
    ]);

    const header = (name: string) => {
      const value = request.headers[name];
      return Array.isArray(value) ? value.join("; ") : (value ?? "");
    };
    const cookies = header("cookie")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const at = part.indexOf("=");
        return { name: part.slice(0, at), value: decodeURIComponent(part.slice(at + 1)) };
      });

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { cookies: { getAll: () => cookies, setAll: () => {} } },
    );
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { message, stack } = errorText(error);
    const digest =
      error && typeof error === "object" && "digest" in error ? ` (digest ${String(error.digest)})` : "";

    await reportError(
      supabase,
      {
        source: `server ${context.routeType}`,
        message: `${message}${digest}`,
        stack,
        url: `${request.method} ${request.path.split(/[?#]/)[0]}`,
        userAgent: header("user-agent"),
      },
      user,
    );
  } catch (failure) {
    console.error("Server error report failed:", failure);
  }
};
