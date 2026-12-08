"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { CountryCode } from "libphonenumber-js";
import { getCountryOptions, type CountryOption } from "@/lib/wa-link";

interface CountryComboboxProps {
  value: CountryCode;
  onChange: (iso: CountryCode) => void;
  id?: string;
}

export function CountryCombobox({ value, onChange, id }: CountryComboboxProps) {
  const generatedId = useId();
  const buttonId = id ?? `country-trigger-${generatedId}`;
  const listboxId = `country-listbox-${generatedId}`;
  const searchInputId = `country-search-${generatedId}`;

  const countries = useMemo(() => getCountryOptions(), []);
  const selected = useMemo(
    () => countries.find((c) => c.iso === value) ?? countries[0],
    [countries, value]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter((c) => c.searchText.includes(q));
  }, [countries, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open]);

  useEffect(() => {
    if (open) {
      const idx = filtered.findIndex((c) => c.iso === value);
      setActiveIndex(idx >= 0 ? idx : 0);
      requestAnimationFrame(() => {
        searchRef.current?.focus();
      });
    } else {
      setQuery("");
    }
  }, [open, value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, activeIndex]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const selectCountry = (option: CountryOption) => {
    onChange(option.iso);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[activeIndex];
      if (target) selectCountry(target);
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        id={buttonId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={`Country dial code: ${selected.name} ${selected.dialCode}`}
        onClick={() => setOpen((prev) => !prev)}
        className="wm-field-input flex h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-sm"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs font-medium text-[var(--text-secondary)]">
            {selected.iso}
          </span>
          <span className="font-mono text-sm font-medium tabular-nums text-[var(--text-primary)]">
            {selected.dialCode}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="wm-pop-in wm-card-shadow absolute left-0 top-full z-40 mt-1.5 w-72 max-w-[calc(100vw-32px)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
            <input
              ref={searchRef}
              id={searchInputId}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Search country, ISO, or +code"
              aria-label="Search country by name, ISO code, or dial code"
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label="Countries"
            className="max-h-60 overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                No matching countries found.
              </li>
            ) : (
              filtered.map((option, idx) => {
                const isSelected = option.iso === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={option.iso}
                    id={`${listboxId}-${option.iso}`}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectCountry(option)}
                    className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm transition-colors duration-100 ${
                      isActive ? "bg-[var(--bg-elevated)]" : "bg-transparent"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex w-7 shrink-0 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                        {option.iso}
                      </span>
                      <span className="truncate text-[var(--text-primary)]">{option.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {option.dialCode}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-[var(--accent-wa)]" strokeWidth={1.5} aria-hidden="true" />
                      )}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
