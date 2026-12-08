"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, History, Trash2, X } from "lucide-react";
import { PresetQrThumbnail } from "@/components/PresetQrThumbnail";
import { formatPresetTimestamp, type QrPreset } from "@/lib/history";
import { getPrintSpec } from "@/lib/print-poster";

interface HistoryDrawerProps {
  open: boolean;
  presets: QrPreset[];
  onClose: () => void;
  onLoadPreset: (preset: QrPreset) => void;
  onDeletePreset: (id: string) => void;
}

export function HistoryDrawer({
  open,
  presets,
  onClose,
  onLoadPreset,
  onDeletePreset,
}: HistoryDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const pointerDownOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const handleCopy = async (preset: QrPreset) => {
    try {
      await navigator.clipboard.writeText(preset.waUrl);
      setCopiedId(preset.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === preset.id ? null : prev));
      }, 1500);
    } catch {
      // Fallback ignored cleanly if clipboard permission denied
    }
  };

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const rect = dialog.getBoundingClientRect();
    return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="history-drawer-title"
      className="wm-drawer"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        pointerDownOutsideRef.current = isPointerOutside(e, dialog);
      }}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (pointerDownOutsideRef.current && isPointerOutside(e, dialog)) {
          onClose();
        }
        pointerDownOutsideRef.current = false;
      }}
    >
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <History className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
          <h2 id="history-drawer-title" className="text-base font-medium text-[var(--text-primary)]">
            Saved QR presets
          </h2>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {presets.length}
          </span>
        </div>

        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Close saved presets drawer"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {!open ? null : presets.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5">
            <p className="text-sm font-medium text-[var(--text-primary)]">No saved presets yet</p>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Valid configurations saved from the studio are stored locally in your browser so you can reload, copy, or export them anytime without creating an account.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-1 inline-flex min-h-[36px] items-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
            >
              Return to studio
            </button>
          </div>
        ) : (
          <ul className="space-y-3">
            {presets.map((preset) => {
              const isCopied = copiedId === preset.id;
              return (
                <li
                  key={preset.id}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <PresetQrThumbnail preset={preset} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {preset.displayName}
                        </p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          {preset.formattedPhone}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {formatPresetTimestamp(preset.createdAt)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                      {preset.config.outputMode === "card"
                        ? preset.config.printSize === "phone"
                          ? "9:16 Phone Card"
                          : `${getPrintSpec(preset.config.printSize).code} Standee`
                        : "Raw QR"}
                    </span>
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                      ECC <span className="font-mono">{preset.eccLevel}</span>
                    </span>
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                      {preset.config.dotStyle}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadPreset(preset);
                        onClose();
                      }}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[var(--accent-wa)] px-3 text-xs font-medium text-[var(--accent-wa-ink)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--accent-wa-hover)]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      Load preset
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(preset)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
                    >
                      {isCopied ? (
                        <Check className="wm-confirm-pop h-3.5 w-3.5 text-[var(--accent-wa)]" strokeWidth={1.5} aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <span aria-live="polite">{isCopied ? "Copied" : "Copy link"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.displayName}`}
                      className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-3">
        <p className="text-xs text-[var(--text-muted)]">
          Stored strictly in browser localStorage. Clearing site data removes saved presets.
        </p>
      </div>
    </dialog>
  );
}
