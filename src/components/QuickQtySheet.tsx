"use client";

import { useState } from "react";

import { Sheet } from "@/components/Sheet";
import {
  UNIT_LABEL,
  displayUnitFor,
  formatQty,
  formatQtyValue,
  normalizeWithUnit,
  quickAmountsFor,
  type UnitType,
} from "@/lib/units";

type QuickQtySheetProps = {
  title: string;
  value: number;
  unit: UnitType;
  onPick: (value: number, unit: UnitType) => void;
  onClose: () => void;
};

/**
 * The common amounts as single taps, so 500 g is not ten presses of a 50 g
 * step. Mounted only while open, which is what resets the typed amount.
 */
export function QuickQtySheet({ title, value, unit, onPick, onClose }: QuickQtySheetProps) {
  // Typed in the unit on screen: a 0.5 kg row reads "500 g", so "750" typed
  // over it has to mean grams, not 750 kg.
  const shown = displayUnitFor(value, unit);
  const [typed, setTyped] = useState("");
  const parsed = Number.parseFloat(typed.replace(",", "."));
  const typedResult = parsed > 0 ? normalizeWithUnit(parsed, shown.unit) : null;
  const current = formatQty(value, unit);

  const pick = (amount: { quantity: number; unit: UnitType }) => {
    onPick(amount.quantity, amount.unit);
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={title} subtitle={`Now ${current}. Tap an amount to set it.`}>
      <div className="grid grid-cols-4 gap-2">
        {quickAmountsFor(unit).map((amount) => {
          const label = formatQty(amount.quantity, amount.unit);
          const selected = label === current;
          return (
            <button
              key={label}
              type="button"
              onClick={() => pick(amount)}
              aria-pressed={selected}
              className={`h-12 rounded-ios text-[16px] font-semibold tabular-nums transition active:scale-95 ${
                selected
                  ? "bg-ios-blue text-white"
                  : "bg-ios-surface-2 text-ios-blue ring-1 ring-inset ring-ios-separator"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (typedResult) pick(typedResult);
        }}
        className="mt-4 flex items-center gap-2 pb-4"
      >
        <label className="flex h-12 min-w-0 flex-1 items-center rounded-ios bg-ios-surface-2 px-4 ring-1 ring-inset ring-ios-separator focus-within:ring-2 focus-within:ring-ios-blue">
          <input
            type="text"
            inputMode="decimal"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={`Other amount, e.g. ${formatQtyValue(shown.unit === "KG" || shown.unit === "L" ? 2.5 : 350, shown.unit)}`}
            aria-label={`Other amount in ${UNIT_LABEL[shown.unit]}`}
            className="min-w-0 flex-1 bg-transparent text-[17px] tabular-nums outline-none"
          />
          <span className="flex-none text-[15px] text-ios-label-2">{UNIT_LABEL[shown.unit]}</span>
        </label>
        <button
          type="submit"
          disabled={!typedResult}
          className="h-12 flex-none rounded-ios bg-ios-blue px-5 text-[16px] font-semibold text-white transition active:scale-95 disabled:opacity-40"
        >
          {typedResult ? `Set ${formatQty(typedResult.quantity, typedResult.unit)}` : "Set"}
        </button>
      </form>
    </Sheet>
  );
}
