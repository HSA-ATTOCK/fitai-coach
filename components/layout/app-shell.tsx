
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Dumbbell,
  LayoutDashboard,
  ChartNoAxesCombined,
  Utensils,
  UserRound,
  LogOut,
  LogIn,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { AppMark } from "@/components/ui/app-mark";
import { useChat } from "@/lib/chat/chat-store";
import { forgetUser, offlineState } from "@/lib/offline/offline";
import { afterSignOut } from "@/lib/after-sign-out";
import { isPublicPath } from "@/lib/public-paths";
import { unsubscribeHere } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";

const links = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/progress", label: "Progress", short: "Progress", icon: ChartNoAxesCombined },
  { href: "/exercise", label: "Exercise", short: "Train", icon: Dumbbell },
  { href: "/food-history", label: "Food History", short: "Food", icon: Utensils },
  { href: "/profile", label: "Profile & Goals", short: "Profile", icon: UserRound },
];

function NavLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={mobile ? "Mobile navigation" : "Main navigation"}
      className={
        mobile
          ? "grid grid-cols-5 gap-1"
          : "setup-hidden flex flex-col gap-2"
      }
    >
      {links.map(({ href, label, short, icon: Icon }) => {
        const active =
          pathname === href ||
          (href !== "/" && pathname.startsWith(`${href}/`));

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`${
              mobile
                ? "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] select-none active:scale-95"
                : "flex items-center gap-3 rounded-xl px-4 py-3 text-sm"
            } transition ${
              active
                ? "bg-lime-300 font-semibold text-zinc-950"
                : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
            }`}
          >
            <Icon size={mobile ? 19 : 18} aria-hidden="true" />
            <span>{mobile ? short : label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { accountEpoch } = useChat();
  // The live workout gets the whole screen. Only classes change, so pages
  // are not remounted.
  const pathname = usePathname();
  const isPublic = isPublicPath(pathname);
  const focused = pathname === "/workout" || isPublic;

  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState("Loading...");
  const [initial, setInitial] = useState("U");
  const [loadingUser, setLoadingUser] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  // Listen for login and logout changes.
  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      // Also covers signing out in another tab and expired sessions.
      if (
        event === "SIGNED_OUT" &&
        !isPublicPath(window.location.pathname)
      ) {
        window.location.replace(afterSignOut());
      }

      setUser(session?.user ?? null);
      setLoggingOut(false);
    });

    async function loadInitialUser() {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (!mounted) return;

      setUser(error ? null : user);
      setLoadingUser(false);
    }

    loadInitialUser();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load the current user's profile whenever the account changes.
  useEffect(() => {
    let mounted = true;

    async function loadProfile() {
      if (!user) {
        setDisplayName("My Account");
        setInitial("U");
        return;
      }

      const supabase = createClient();

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;

      const name =
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.email ||
        "My Account";

      setDisplayName(name);
      setInitial(name.trim().charAt(0).toUpperCase() || "U");
    }

    loadProfile();

    return () => {
      mounted = false;
    };
  }, [user]);

  async function handleLogout() {
    if (loggingOut) return;

    const { pending } = offlineState();
    if (
      pending > 0 &&
      !window.confirm(
        `${pending} ${pending === 1 ? "entry is" : "entries are"} not sent yet and will be lost. Log out anyway?`,
      )
    ) {
      return;
    }

    setLoggingOut(true);

    try {
      const supabase = createClient();
      // Reminders for this account stop on this phone.
      await unsubscribeHere(supabase);
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("Logout failed:", error);
        alert("Unable to log out. Check your connection and try again.");
        return;
      }

      if (user) await forgetUser(user.id);
      setUser(null);
      setDisplayName("My Account");
      setInitial("U");
      setLoggingOut(false);

      // A full load: the router may remember redirects from the old login state.
      window.location.replace("/login");
    } catch (error) {
      console.error("Logout failed:", error);
      alert("Something went wrong while logging out.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#080a09] text-[#f4f7f3]">
      <a
        href="#content"
        className="sr-only z-[100] rounded-lg bg-lime-300 px-4 py-2 font-bold text-zinc-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      {/* Desktop Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden w-[250px] flex-col border-r border-white/5 bg-[#0d0f0e] px-4 py-6 ${focused ? "" : "md:flex"}`}
      >
        <Link href="/" className="mb-5 flex items-center gap-3 px-2">
          <AppMark className="h-10 w-10 rounded-xl" />

          <span>
            <strong className="block text-lg">FitAI Coach</strong>
            <small className="text-xs text-zinc-400">
              Fitness companion
            </small>
          </span>
        </Link>

        <NavLinks />

        {/* Account Section */}
        <div className="mt-auto border-t border-white/5 pt-4">
          {!loadingUser && user ? (
            <>
              <div className="flex items-center gap-3 rounded-xl bg-zinc-900 p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime-300 font-bold text-zinc-950">
                  {initial}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {displayName}
                  </p>

                  <p className="text-xs text-zinc-400">
                    Signed-in account
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogOut size={15} />
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="flex w-full items-center gap-3 rounded-xl bg-lime-300 px-4 py-3 text-sm font-bold text-zinc-950 transition-colors hover:bg-lime-200"
            >
              <LogIn size={17} />
              {loadingUser ? "Loading account..." : "Login"}
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className={`min-h-dvh ${focused ? "" : "md:pl-[250px]"}`}>
        {/* Header */}
        <header
          className={`safe-x safe-top sticky top-0 z-30 min-h-16 items-center justify-between border-b border-white/5 bg-[#080a09]/90 backdrop-blur-xl sm:px-6! lg:px-8! ${
            isPublic ? "flex" : focused ? "hidden" : "flex md:hidden"
          }`}
        >
          <Link
            href={user ? "/dashboard" : "/"}
            className="flex min-h-11 items-center gap-2"
          >
            <AppMark className="h-9 w-9 rounded-[10px]" />
            <strong>FitAI Coach</strong>
          </Link>

          {!loadingUser && (
            <div className="flex items-center gap-2">
              {user ? (
                <>
                  {isPublic && (
                    <Link
                      href="/dashboard"
                      className="flex min-h-11 items-center rounded-xl bg-lime-300 px-4 text-sm font-bold text-zinc-950 hover:bg-lime-200"
                    >
                      Dashboard
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    aria-label={`Log out ${displayName}`}
                    className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span className="hidden sm:inline">Log out</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/signup"
                    className="flex min-h-11 items-center rounded-xl bg-lime-300 px-4 text-sm font-bold text-zinc-950 hover:bg-lime-200"
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          )}
        </header>

        {/* Page Content */}
        <main
          id="content"
          className={`safe-x mx-auto w-full max-w-[1600px] pt-5 sm:px-6! md:pb-8 lg:px-8! ${
            focused
              ? "pb-[calc(2rem+env(safe-area-inset-bottom))]"
              : "pb-[calc(6.5rem+env(safe-area-inset-bottom))]"
          }`}
        >
          {/* Remount pages when the account is left: the router can keep
              visited pages and their state alive between navigations. */}
          <Fragment key={accountEpoch}>{children}</Fragment>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <div
        className={`setup-hidden fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0d0f0e]/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:hidden ${focused ? "hidden" : ""}`}
      >
        <NavLinks mobile />
      </div>
    </div>
  );
}
