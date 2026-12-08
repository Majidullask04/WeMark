"use client";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (next: T) => void;
  gridTemplateColumns?: string;
  stackOnMobile?: boolean;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  gridTemplateColumns,
  stackOnMobile = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`grid gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-1 ${
        stackOnMobile ? "grid-cols-1 sm:grid-cols-3" : ""
      }`}
      style={
        stackOnMobile
          ? undefined
          : {
              gridTemplateColumns:
                gridTemplateColumns ?? `repeat(${options.length}, minmax(0, 1fr))`,
            }
      }
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`flex min-h-[34px] items-center justify-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
              active
                ? "wm-segment-active bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-hairline)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
