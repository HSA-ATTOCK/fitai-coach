import Link from "next/link";
import type { ReactNode } from "react";

export const CONTACT_EMAIL = "hsaupwork@gmail.com";
export const LEGAL_UPDATED = "5 December 2026";

export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-3xl py-4 text-[15px] leading-7 text-zinc-300 sm:py-8">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-lime-300">
        FitAI Coach
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-zinc-400">Last updated {LEGAL_UPDATED}</p>
      <p className="mt-6">{intro}</p>
      <div className="mt-8 space-y-8 [&_a]:font-semibold [&_a]:text-lime-300 [&_a]:underline-offset-4 hover:[&_a]:underline [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_li]:mt-2 [&_p]:mt-3 [&_strong]:text-white [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
      <p className="mt-10 border-t border-white/10 pt-6 text-sm">
        Questions? Email <a className="font-semibold text-lime-300" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        See also the <Link className="font-semibold text-lime-300" href={title === "Privacy Policy" ? "/terms" : "/privacy"}>{title === "Privacy Policy" ? "Terms of Use" : "Privacy Policy"}</Link>.
      </p>
    </article>
  );
}

/** Small links to the legal pages, for page footers. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap gap-x-5 text-xs text-zinc-400 ${className}`}>
      <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-white">
        Privacy Policy
      </Link>
      <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-white">
        Terms of Use
      </Link>
      <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex min-h-11 items-center hover:text-white">
        Contact
      </a>
    </nav>
  );
}
