
import { isSetupComplete } from "@/lib/onboarding";
import { hasSecondFactor } from "@/lib/supabase/mfa";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Remembers a finished setup, so the database is asked only once. It only skips
// the setup screen: data access is still controlled by the database.
const SETUP_COOKIE = "fitai-setup";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // Refresh the session and retrieve authenticated user claims.
  const { data, error } = await supabase.auth.getClaims();

  const claims = error ? null : (data?.claims ?? null);

  const pathname = request.nextUrl.pathname;

  // Pages that require authentication.
  const protectedRoutes = [
    "/dashboard",
    "/progress",
    "/food-history",
    "/profile",
    "/exercise",
    "/workout",
  ];

  const isProtectedRoute = protectedRoutes.some(
    (route) =>
      pathname === route || pathname.startsWith(`${route}/`)
  );

  // Pages that authenticated users should not revisit.
  const authRoutes = ["/login", "/signup"];

  const isAuthRoute = authRoutes.includes(pathname);
  const isAuthenticated = Boolean(claims);

  // Keep refreshed session cookies when answering with a redirect.
  const redirect = (url: URL) => {
    const response = NextResponse.redirect(url);
    supabaseResponse.cookies
      .getAll()
      .forEach((cookie) => response.cookies.set(cookie));
    return response;
  };

  // Redirect unauthenticated users to login.
  if (isProtectedRoute && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);

    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);

    return redirect(loginUrl);
  }

  // Accounts with two-factor authentication must enter a code first. The auth
  // server is asked, because the cookie could be out of date.
  if (isProtectedRoute && claims && claims.aal !== "aal2") {
    const { data: auth } = await supabase.auth.getUser();

    if (auth.user && hasSecondFactor(auth.user)) {
      const codeUrl = new URL("/two-factor", request.url);
      codeUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
      return redirect(codeUrl);
    }
  }

  // Setup must be finished before any page other than the dashboard, which
  // shows the setup itself.
  const userId = claims?.sub;

  if (
    isProtectedRoute &&
    userId &&
    pathname !== "/dashboard" &&
    request.cookies.get(SETUP_COOKIE)?.value !== userId
  ) {
    const [profile, onboarding] = await Promise.all([
      supabase
        .from("profiles")
        .select("age, height_cm, weight_kg, daily_calories")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("fitness_onboarding")
        .select("status")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    if (profile.error || onboarding.error) {
      // A database problem should not lock people out.
      console.error("Setup check failed:", profile.error ?? onboarding.error);
    } else if (isSetupComplete(profile.data, onboarding.data?.status)) {
      supabaseResponse.cookies.set(SETUP_COOKIE, userId, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    } else {
      return redirect(new URL("/dashboard", request.url));
    }
  }

  // Redirect authenticated users away from login/signup.
  if (isAuthRoute && isAuthenticated) {
    return redirect(new URL("/dashboard", request.url));
  }

  return supabaseResponse;
}
