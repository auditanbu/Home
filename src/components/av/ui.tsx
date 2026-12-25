"use client";

import Link from "next/link";

import { monthKeyToLabel, shiftMonthKey } from "@/lib/dates";
import { STALE_PAGE_ERROR } from "./safely";

export const INPUT_CLASS =
  "h-12 w-full min-w-0 rounded-ios bg-ios-surface-2 px-4 text-[16px] outline-none ring-1 ring-inset ring-ios-separator focus:ring-2 focus:ring-ios-blue";

export const PRIMARY_BUTTON =
  "h-12 w-full rounded-ios bg-ios-blue text-[16px] font-semibold text-white transition active:scale-[0.99] disabled:opacity-50";

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <span className="block pb-1.5 text-[13px] font-medium text-ios-label-2">{label}</span>
      {children}
      {hint ? <p className="pt-1 text-[12px] text-ios-label-3">{hint}</p> : null}
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-9 rounded-full px-3.5 text-[14px] font-medium transition active:scale-95 ${
        active ? "bg-ios-blue text-white" : "bg-ios-surface-2 text-ios-label-2 ring-1 ring-inset ring-ios-separator"
      }`}
    >
      {children}
    </button>
  );
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="rounded-ios bg-ios-red-soft px-3 py-2 text-[14px] text-ios-red">
      {error}
      {error === STALE_PAGE_ERROR ? (
        <button type="button" onClick={() => window.location.reload()} className="ml-2 font-semibold underline active:opacity-60">
          Reload
        </button>
      ) : null}
    </p>
  ) : null;
}

/** "Nov 2026" with arrows to the month before and after. */
export function MonthSwitcher({ monthKey, basePath }: { monthKey: string; basePath: string }) {
  const arrow = "flex h-9 w-9 items-center justify-center rounded-full bg-ios-surface text-ios-blue shadow-ios active:scale-95";
  return (
    <div className="flex items-center gap-2">
      <Link href={`${basePath}?month=${shiftMonthKey(monthKey, -1)}`} aria-label="Previous month" className={arrow}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </Link>
      <span className="min-w-[5.5rem] text-center text-[15px] font-semibold">{monthKeyToLabel(monthKey)}</span>
      <Link href={`${basePath}?month=${shiftMonthKey(monthKey, 1)}`} aria-label="Next month" className={arrow}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </Link>
    </div>
  );
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Today's date in India as "YYYY-MM-DD", for a date input. */
export function todayIst(): string {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** A stored instant as the India date a date input shows. */
export function isoToDateInput(iso: string): string {
  return new Date(Date.parse(iso) + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * A picked date back to an instant: now, if it is today (so the day's lines
 * keep the order they were entered in), otherwise noon in India, which never
 * slips into another day whichever timezone reads it. A cleared date gives "",
 * which the server answers with "Pick a date."
 */
export function dateInputToIso(date: string, keepIso?: string): string {
  if (!date) return "";
  if (keepIso && isoToDateInput(keepIso) === date) return keepIso;
  if (date === todayIst()) return new Date().toISOString();
  return new Date(`${date}T12:00:00+05:30`).toISOString();
}

/** Parses a typed rupee amount; blank is 0. */
export function parseAmount(value: string): number {
  const parsed = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path d="M12 6v12M6 12h12" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M16 16l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Small integer stepper for piece counts. */
export function QtyStepper({
  value,
  onChange,
  max,
  min = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  min?: number;
}) {
  const button =
    "flex h-9 w-9 items-center justify-center rounded-full bg-ios-surface text-ios-blue shadow-sm active:scale-95 disabled:text-ios-label-3 disabled:shadow-none";
  return (
    <div className="inline-flex items-center rounded-full bg-ios-surface-2 p-0.5 ring-1 ring-inset ring-ios-separator">
      <button type="button" aria-label="Fewer" disabled={value <= min} onClick={() => onChange(value - 1)} className={button}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path d="M6 12h12" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
        </svg>
      </button>
      <span className="min-w-[2.25rem] text-center text-[16px] font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label="More"
        disabled={max !== undefined && value >= max}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path d="M12 6v12M6 12h12" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
