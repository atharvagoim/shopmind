import { useEffect, useState, type CSSProperties } from "react";

export interface Range {
  min: number;
  max: number;
}

/** The ends of the track as drawn in the design. Typing a price beyond them widens the track. */
const DEFAULT: Range = { min: 299, max: 1999 };
export const DEFAULT_PRICE = DEFAULT;

function PriceBox({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const n = Number(draft);
    if (draft !== null && draft !== "" && Number.isFinite(n)) onCommit(n);
    setDraft(null);
  };
  const shown = draft ?? String(value);
  return (
    <input
      className="price-box" inputMode="numeric" aria-label={label} title="Click to type any price"
      style={{ width: `${Math.max(3, shown.length) + 1}ch` }}
      value={shown}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 7))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
    />
  );
}

interface Props {
  value: Range;
  /** The usual range for the product being searched: the track stretches to fit it. */
  suggested: Range;
  onChange: (r: Range) => void;
}

export default function PriceSlider({ value, suggested, onChange }: Props) {
  const [bounds, setBounds] = useState<Range>(suggested);
  useEffect(() => setBounds(suggested), [suggested]);
  // The track always reaches the chosen values, even if they were set on the other copy of this slider.
  const low = Math.min(bounds.min, value.min);
  const high = Math.max(bounds.max, value.max);
  const span = Math.max(1, high - low);
  const at = (n: number) => ((n - low) / span) * 100;
  const from = at(value.min) / 100;
  const to = at(value.max) / 100;
  // Smallest distance between the two tags, as a share of the track.
  const APART = 0.34;
  const lowTag = Math.min(from, Math.max(0, to - APART));
  const highTag = Math.max(to, Math.min(1, lowTag + APART));
  const step = span > 20000 ? 500 : span > 5000 ? 100 : 1;

  const apply = (next: Range) => {
    // A typed price beyond either end widens the track.
    setBounds({ min: Math.min(suggested.min, next.min), max: Math.max(suggested.max, next.max) });
    onChange(next);
  };

  const typed = (side: "min" | "max", n: number) => {
    const next = side === "min"
      ? { min: n, max: Math.max(n + 1, value.max) }
      : { min: Math.min(value.min, Math.max(0, n - 1)), max: Math.max(1, n) };
    apply(next);
  };

  return (
    <fieldset className="price" aria-label="Price range" style={{ "--from": at(value.min) / 100, "--to": at(value.max) / 100, "--low-tag": lowTag, "--high-tag": highTag } as CSSProperties}>
      <div className="track">
        <div className="rail" />
        <div className="chosen" />
        <input type="range" aria-label="Lowest price" min={low} max={high} step={step} value={value.min}
          onChange={(e) => onChange({ ...value, min: Math.min(Number(e.target.value), value.max - 1) })} />
        <input type="range" aria-label="Highest price" min={low} max={high} step={step} value={value.max}
          onChange={(e) => onChange({ ...value, max: Math.max(Number(e.target.value), value.min + 1) })} />
        <span className="knob low" aria-hidden="true" />
        <span className="knob high" aria-hidden="true" />
      </div>
      <div className="amounts">
        <span className="amount low"><b aria-hidden="true">₹</b><PriceBox label="Lowest price in rupees" value={value.min} onCommit={(n) => typed("min", n)} /></span>
        <span className="amount high"><b aria-hidden="true">₹</b><PriceBox label="Highest price in rupees" value={value.max} onCommit={(n) => typed("max", n)} /></span>
      </div>
    </fieldset>
  );
}
