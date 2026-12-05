"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  CircleAlert,
  Eye,
  EyeOff,
  type LucideIcon,
} from "lucide-react";

import { emailSuggestion, passwordRules, passwordStrength } from "@/lib/auth-fields";

/** How long to wait after typing stops before pointing out a problem. */
const PAUSE_MS = 700;

interface AuthFieldProps {
  id: string;
  label: string;
  icon: LucideIcon;
  type?: "text" | "email" | "password";
  autoComplete: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** What is wrong with the value, or "" when it is fine. */
  problem: string;
  /** Shown once the value is fine. Without it there is no "correct" mark. */
  okText?: string;
  /** Shows the problem at once, without waiting for a pause. */
  immediate?: boolean;
  /** The form was submitted, so empty fields count as problems too. */
  submitted: boolean;
  /** Beside the label. */
  action?: ReactNode;
  children?: ReactNode;
}

/** A labelled input that is checked while the person types. */
export function AuthField({
  id,
  label,
  icon: Icon,
  type = "text",
  autoComplete,
  placeholder,
  value,
  onChange,
  problem,
  okText,
  immediate = false,
  submitted,
  action,
  children,
}: AuthFieldProps) {
  const [visible, setVisible] = useState(false);
  const [left, setLeft] = useState(false);
  const [paused, setPaused] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const invalid =
    Boolean(problem) &&
    (submitted || (value !== "" && (left || paused || immediate)));
  const valid = !problem && Boolean(okText);
  const suggestion = type === "email" && !problem ? emailSuggestion(value) : "";
  const statusId = `${id}-status`;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium text-white">
          {label}
        </label>
        {action}
      </div>

      <div
        className={`flex items-center rounded-xl border bg-[#121413] px-4 transition ${
          invalid
            ? "border-red-400"
            : valid && !suggestion
              ? "border-[#96da06]"
              : "border-[#424935] focus-within:border-[#b0f734]"
        } has-[input:focus]:ring-2 has-[input:focus]:ring-[#b0f734]/60`}
      >
        <Icon size={17} aria-hidden="true" className="shrink-0 text-zinc-400" />
        <input
          id={id}
          type={type === "password" && visible ? "text" : type}
          autoComplete={autoComplete}
          // Phones must not capitalise or correct these.
          autoCapitalize={type === "text" ? "words" : "none"}
          spellCheck={false}
          required
          aria-invalid={invalid}
          aria-describedby={statusId}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setPaused(false);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setPaused(true), PAUSE_MS);
          }}
          onKeyUp={(event) =>
            type === "password" &&
            setCapsLock(event.getModifierState("CapsLock"))
          }
          onBlur={() => {
            setLeft(true);
            setCapsLock(false);
          }}
          placeholder={placeholder}
          className="auth-input w-full min-w-0 bg-transparent px-3 py-3 text-base text-white outline-none placeholder:text-zinc-500"
        />
        {invalid && (
          <CircleAlert
            size={17}
            aria-hidden="true"
            className="shrink-0 text-red-300"
          />
        )}
        {valid && !suggestion && (
          <Check
            size={17}
            aria-hidden="true"
            className="shrink-0 text-[#b0f734]"
          />
        )}
        {type === "password" && (
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-[#96da06]"
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>

      {/* Always takes up a line, so the page does not jump while typing. */}
      <p
        id={statusId}
        aria-live="polite"
        className={`mt-1.5 min-h-4 text-xs leading-4 ${
          invalid
            ? "text-red-300"
            : capsLock || suggestion
              ? "text-amber-200"
              : "text-[#b0f734]"
        }`}
      >
        {invalid ? (
          problem
        ) : capsLock ? (
          "Caps Lock is on."
        ) : suggestion ? (
          <>
            Did you mean{" "}
            <button
              type="button"
              onClick={() => {
                onChange(suggestion);
                focusField(id);
              }}
              className="break-all font-bold underline"
            >
              {suggestion}
            </button>
            ?
          </>
        ) : valid ? (
          okText
        ) : null}
      </p>

      {children}
    </div>
  );
}

const STRENGTH = {
  Weak: { bars: 1, color: "bg-red-400" },
  Fair: { bars: 2, color: "bg-amber-300" },
  Good: { bars: 3, color: "bg-[#96da06]" },
  Strong: { bars: 4, color: "bg-[#b0f734]" },
};

/** The strength and rules of a new password, updated with every key. */
export function PasswordGuide({ value }: { value: string }) {
  const strength = passwordStrength(value);
  const { bars, color } = STRENGTH[strength];

  return (
    <div className="mt-2">
      <div className="flex h-4 items-center gap-3">
        <div className="flex flex-1 gap-1.5" aria-hidden="true">
          {[1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                value && bar <= bars ? color : "bg-white/10"
              }`}
            />
          ))}
        </div>
        <span className="w-12 text-right text-xs font-bold text-zinc-300">
          {value ? strength : ""}
        </span>
      </div>

      <ul className="mt-3 grid gap-1.5 text-xs sm:grid-cols-2">
        {passwordRules(value).map((rule) => (
          <li
            key={rule.label}
            className={`flex items-center gap-2 ${
              rule.met ? "text-[#b0f734]" : "text-zinc-400"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                rule.met ? "bg-[#b0f734] text-[#121413]" : "border border-zinc-500"
              }`}
            >
              {rule.met && <Check size={11} strokeWidth={3} />}
            </span>
            {rule.label}
            {rule.required && " (required)"}
            <span className="sr-only">{rule.met ? ", done" : ", not yet"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Moves to the first field that has a problem. */
export function focusField(id: string) {
  document.getElementById(id)?.focus();
}
