"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { QuickQtySheet } from "@/components/QuickQtySheet";
import {
  UNIT_LABEL,
  displayUnitFor,
  formatQtyValue,
  incrementWithUnit,
  minFor,
  normalizeWithUnit,
  quickAmountsFor,
  roundQty,
  stepFor,
  type UnitType,
} from "@/lib/units";

type StepperProps = {
  value: number;
  unit: UnitType;
  /** Fires with the new amount and, for g/ml crossing 1000, the promoted unit (kg/L). */
  onChange: (value: number, unit: UnitType) => void;
  disabled?: boolean;
  /** Compact fits inside a list row; regular is used inside sheets. */
  size?: "compact" | "regular";
  "aria-label"?: string;
  /**
   * Floor for the decrease button, in place of the unit's normal minimum
   * (one step). Pair with `onBelowMin` to let "-" walk past the usual
   * floor down to this value instead of disabling.
   */
  minOverride?: number;
  /** Fires instead of decrementing once the value is already at the floor. */
  onBelowMin?: () => void;
  /**
   * Set to make tapping a weight or volume open a sheet of common amounts
   * under this title. Leave out inside a Sheet — two must never stack.
   */
  quickTitle?: string;
};

const HOLD_DELAY_MS = 450;
const HOLD_INTERVAL_MS = 110;
const HOLD_FAST_AFTER_TICKS = 8;
const HOLD_FAST_INTERVAL_MS = 45;

/**
 * iOS-style +/- stepper whose increment follows the item's unit:
 *
 *   g, ml  -> 50   (50 → 100 → 150, promotes to kg/L at 1000)
 *   kg, L  -> 0.5  (0.5 → 1 → 1.5)
 *   Rs     -> 10   (₹10 → ₹20)
 *   blank  -> 1    (1 → 2 → 3)
 *
 * Press and hold either button to repeat, and tap the value to type an
 * exact amount (which snaps back onto the unit's step grid on blur). With
 * `quickTitle`, tapping a weight or volume offers common amounts instead.
 */
export function Stepper({
  value,
  unit,
  onChange,
  disabled = false,
  size = "regular",
  "aria-label": ariaLabel,
  minOverride,
  onBelowMin,
  quickTitle,
}: StepperProps) {
  const [quickOpen, setQuickOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const timers = useRef<{ timeout?: ReturnType<typeof setTimeout>; interval?: ReturnType<typeof setInterval> }>({});
  const latestValue = useRef(value);
  const latestUnit = useRef(unit);
  const latestMinOverride = useRef(minOverride);
  const latestOnBelowMin = useRef(onBelowMin);
  latestValue.current = value;
  latestUnit.current = unit;
  latestMinOverride.current = minOverride;
  latestOnBelowMin.current = onBelowMin;

  const stopHold = useCallback(() => {
    if (timers.current.timeout) clearTimeout(timers.current.timeout);
    if (timers.current.interval) clearInterval(timers.current.interval);
    timers.current = {};
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const apply = useCallback(
    (direction: 1 | -1) => {
      if (direction === 1) {
        const result = incrementWithUnit(latestValue.current, latestUnit.current);
        if (result.quantity !== latestValue.current || result.unit !== latestUnit.current) {
          latestValue.current = result.quantity;
          latestUnit.current = result.unit;
          onChange(result.quantity, result.unit);
        }
      } else {
        const floor = latestMinOverride.current ?? minFor(latestUnit.current);
        if (latestValue.current <= floor) {
          latestOnBelowMin.current?.();
          return;
        }
        const next = roundQty(
          Math.max(latestValue.current - stepFor(latestUnit.current), floor),
          latestUnit.current,
        );
        if (next !== latestValue.current) {
          latestValue.current = next;
          onChange(next, latestUnit.current);
        }
      }
    },
    [onChange],
  );

  const startHold = useCallback(
    (direction: 1 | -1) => {
      if (disabled) return;
      apply(direction);
      stopHold();

      timers.current.timeout = setTimeout(() => {
        let ticks = 0;
        const run = (delay: number) => {
          timers.current.interval = setInterval(() => {
            ticks += 1;
            apply(direction);
            if (ticks === HOLD_FAST_AFTER_TICKS && delay !== HOLD_FAST_INTERVAL_MS) {
              if (timers.current.interval) clearInterval(timers.current.interval);
              run(HOLD_FAST_INTERVAL_MS);
            }
          }, delay);
        };
        run(HOLD_INTERVAL_MS);
      }, HOLD_DELAY_MS);
    },
    [apply, disabled, stopHold],
  );

  const commitDraft = () => {
    const parsed = Number.parseFloat(draft.replace(",", "."));
    setEditing(false);
    if (Number.isFinite(parsed)) {
      const result = normalizeWithUnit(parsed, unit);
      if (result.quantity !== value || result.unit !== unit) {
        onChange(result.quantity, result.unit);
      }
    }
  };

  const atMinimum = value <= (minOverride ?? minFor(unit)) && !onBelowMin;
  const compact = size === "compact";
  const buttonSize = compact ? "h-10 w-10" : "h-12 w-12";
  const valueWidth = compact ? "min-w-[4.25rem]" : "min-w-[5.5rem]";
  const unitLabel = UNIT_LABEL[unit];
  const hasQuick = quickTitle !== undefined && quickAmountsFor(unit).length > 0;
  // Display only (0.5 kg reads as 500 g) — editing stays in the item's
  // stored unit so a typed amount round-trips without surprises.
  const display = displayUnitFor(value, unit);
  const displayUnitLabel = UNIT_LABEL[display.unit];

  return (
    <div
      className={`inline-flex select-none items-center rounded-full bg-ios-surface-2 p-1 ring-1 ring-inset ring-ios-separator ${
        disabled ? "opacity-50" : ""
      }`}
      role="group"
      aria-label={ariaLabel ?? `Quantity, steps of ${stepFor(unit)} ${unitLabel || "units"}`}
    >
      <button
        type="button"
        aria-label={`Decrease by ${stepFor(unit)}`}
        disabled={disabled || atMinimum}
        onPointerDown={() => startHold(-1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onContextMenu={(event) => event.preventDefault()}
        className={`${buttonSize} flex items-center justify-center rounded-full bg-ios-surface text-ios-blue shadow-sm transition active:scale-95 disabled:text-ios-label-3 disabled:shadow-none`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
          <path d="M6 12h12" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
        </svg>
      </button>

      {editing ? (
        <input
          autoFocus
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitDraft();
            if (event.key === "Escape") setEditing(false);
          }}
          className={`${valueWidth} bg-transparent text-center text-[17px] font-semibold tabular-nums outline-none`}
        />
      ) : (
        <button
          type="button"
          disabled={disabled}
          aria-haspopup={hasQuick ? "dialog" : undefined}
          onClick={() => {
            if (hasQuick) {
              setQuickOpen(true);
              return;
            }
            setDraft(formatQtyValue(value, unit));
            setEditing(true);
          }}
          className={`${valueWidth} text-center text-[17px] font-semibold tabular-nums`}
        >
          {unit === "RS" ? "₹" : ""}
          {formatQtyValue(display.quantity, display.unit)}
          {displayUnitLabel && unit !== "RS" ? (
            <span className="ml-1 text-[13px] font-medium text-ios-label-2">{displayUnitLabel}</span>
          ) : null}
          {hasQuick ? (
            <svg viewBox="0 0 24 24" className="ml-0.5 inline h-3 w-3 text-ios-blue" aria-hidden>
              <path
                d="M6 9l6 6 6-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
        </button>
      )}

      <button
        type="button"
        aria-label={`Increase by ${stepFor(unit)}`}
        disabled={disabled}
        onPointerDown={() => startHold(1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onContextMenu={(event) => event.preventDefault()}
        className={`${buttonSize} flex items-center justify-center rounded-full bg-ios-surface text-ios-blue shadow-sm transition active:scale-95 disabled:text-ios-label-3 disabled:shadow-none`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
          <path
            d="M12 6v12M6 12h12"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
          />
        </svg>
      </button>

      {quickOpen && quickTitle !== undefined ? (
        <QuickQtySheet
          title={quickTitle}
          value={value}
          unit={unit}
          onPick={onChange}
          onClose={() => setQuickOpen(false)}
        />
      ) : null}
    </div>
  );
}
