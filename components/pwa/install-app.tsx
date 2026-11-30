"use client";

import { useState, useSyncExternalStore } from "react";
import { Download, EllipsisVertical, PlusSquare, Share, X } from "lucide-react";

import { AppMark } from "@/components/ui/app-mark";
import { Dialog } from "@/components/ui/dialog";
import { askToInstall, installWay, onInstallChange } from "@/lib/pwa";

const HIDDEN_KEY = "fitai:install-hidden";

function useInstallWay() {
  return useSyncExternalStore(onInstallChange, installWay, () => null);
}

function Steps({ ios, onClose }: { ios: boolean; onClose: () => void }) {
  const steps = ios
    ? [
        { icon: Share, text: "Tap the Share button in your browser." },
        { icon: PlusSquare, text: "Choose “Add to Home Screen”." },
        { icon: Download, text: "Tap “Add”. FitAI opens from its own icon." },
      ]
    : [
        { icon: EllipsisVertical, text: "Open your browser's menu." },
        {
          icon: PlusSquare,
          text: "Choose “Install app” or “Add to Home screen”.",
        },
        { icon: Download, text: "Confirm. FitAI opens from its own icon." },
      ];

  return (
    <Dialog labelledBy="install-title" onClose={onClose} className="max-w-sm">
      <div className="flex items-center gap-3">
        <AppMark className="h-12 w-12 rounded-2xl" />
        <h2 id="install-title" className="text-lg font-bold">
          Install FitAI Coach
        </h2>
      </div>
      <ol className="mt-5 space-y-4">
        {steps.map(({ icon: Icon, text }, index) => (
          <li key={text} className="flex items-center gap-3 text-sm leading-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
              <Icon size={19} aria-hidden="true" />
            </span>
            <span>
              {index + 1}. {text}
            </span>
          </li>
        ))}
      </ol>
      {ios && (
        <p className="mt-4 text-xs leading-5 text-zinc-400">
          No such choice? Open this page in Safari and try again.
        </p>
      )}
      <button
        type="button"
        onClick={onClose}
        className="mt-6 min-h-12 w-full rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200"
      >
        Got it
      </button>
    </Dialog>
  );
}

/** Puts the app on the home screen. Nothing is shown once it is there. */
export function InstallButton({ className = "" }: { className?: string }) {
  const way = useInstallWay();
  const [steps, setSteps] = useState(false);

  if (way === null || way === "installed") return null;

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (way !== "prompt" || !(await askToInstall())) setSteps(true);
        }}
        className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-lime-300/30 bg-lime-300/[0.07] px-5 text-sm font-semibold text-lime-300 hover:bg-lime-300/[0.12] ${className}`}
      >
        <Download size={17} aria-hidden="true" /> Install app
      </button>
      {steps && <Steps ios={way === "ios"} onClose={() => setSteps(false)} />}
    </>
  );
}

const noChange = () => () => {};

/** A reminder for phones, until it is closed. */
export function InstallBanner() {
  const way = useInstallWay();
  const [closed, setClosed] = useState(false);
  const closedBefore = useSyncExternalStore(
    noChange,
    () => {
      try {
        return localStorage.getItem(HIDDEN_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => true,
  );

  if (closed || closedBefore || way === null || way === "installed") {
    return null;
  }

  return (
    <section
      aria-label="Install FitAI Coach"
      className="flex items-center gap-3 rounded-2xl border border-lime-300/20 bg-[#111512] p-3 md:hidden"
    >
      <AppMark className="h-11 w-11 shrink-0 rounded-xl" />
      <p className="min-w-0 flex-1 text-sm font-semibold leading-5">
        Get the app on your home screen
      </p>
      <InstallButton className="min-h-11! shrink-0 px-3! [&_svg]:hidden" />
      <button
        type="button"
        aria-label="Hide this message"
        onClick={() => {
          setClosed(true);
          try {
            localStorage.setItem(HIDDEN_KEY, "1");
          } catch {
            // Hidden until the next visit.
          }
        }}
        className="-ml-1 flex h-11 w-9 shrink-0 items-center justify-center text-zinc-400 hover:text-white"
      >
        <X size={17} aria-hidden="true" />
      </button>
    </section>
  );
}

/** For the profile page. */
export function InstallCard() {
  const way = useInstallWay();
  if (way === null || way === "installed") return null;

  return (
    <section className="rounded-2xl border border-white/5 bg-[#111512] p-5 sm:p-6">
      <h2 className="font-bold text-white">Get the app</h2>
      <p className="mt-1 text-xs leading-5 text-zinc-400">
        Add FitAI Coach to your home screen. It opens full screen, like any
        other app.
      </p>
      <InstallButton className="mt-4" />
    </section>
  );
}
