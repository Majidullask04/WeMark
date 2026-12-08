"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { CountryCombobox } from "@/components/CountryCombobox";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { LiveQrPreview } from "@/components/LiveQrPreview";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  deletePresetFromHistory,
  loadHistory,
  savePresetToHistory,
  type CenterBadgeMode,
  type PrintSizePreset,
  type PrintTheme,
  type QrCornerStyle,
  type QrDotStyle,
  type QrPreset,
  type QrStudioConfig,
  type StudioOutputMode,
} from "@/lib/history";
import {
  getPrintSpec,
  getRecommendedScanDistance,
  PRINT_SIZE_LIST,
  resolveEffectivePrintConfig,
} from "@/lib/print-poster";
import {
  CURATED_SWATCHES,
  evaluateQrContrast,
  normalizeHex,
} from "@/lib/qr-contrast";
import {
  exportQrPdf,
  exportQrPng,
  exportQrSvg,
  getEffectiveEccLevel,
} from "@/lib/qr-export";
import {
  buildWaLink,
  MESSAGE_TEMPLATES,
  sanitizePhoneInput,
} from "@/lib/wa-link";

const MAX_MESSAGE_CHARS = 500;

const DEFAULT_CONFIG: QrStudioConfig = {
  country: "IN",
  rawPhone: "",
  message: "",
  dotStyle: "square",
  cornerStyle: "square",
  quietZone: 18,
  fgColor: "#0F1412",
  bgColor: "#FFFFFF",
  centerBadge: "none",
  customLogoDataUrl: null,
  outputMode: "card",
  printSize: "a5",
  printTheme: "editorial-sage",
  cardTitle: "Chat with us on WhatsApp",
  cardSubtitle: "Scan the QR code to message us directly.",
  cardServiceLine: "",
  cardShowPhone: true,
  cardShowScanSteps: true,
  cardIncludeCropMarks: false,
};

export function WaMarkStudio() {
  const phoneInputId = useId();
  const phoneErrorId = useId();
  const shopNameInputId = useId();
  const messageInputId = useId();
  const quietZoneId = useId();
  const fgHexId = useId();
  const bgHexId = useId();
  const logoUploadId = useId();
  const cardTitleId = useId();
  const cardSubtitleId = useId();
  const cardServiceLineId = useId();
  const cardShowPhoneId = useId();
  const cardShowScanStepsId = useId();
  const cardCropMarksId = useId();

  const [config, setConfig] = useState<QrStudioConfig>(DEFAULT_CONFIG);
  const [phoneTouched, setPhoneTouched] = useState(false);

  const [fgHexDraft, setFgHexDraft] = useState(DEFAULT_CONFIG.fgColor);
  const [bgHexDraft, setBgHexDraft] = useState(DEFAULT_CONFIG.bgColor);

  const [copiedLink, setCopiedLink] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [exportBusy, setExportBusy] = useState<"png" | "svg" | "pdf" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [presets, setPresets] = useState<QrPreset[]>([]);

  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPresets(loadHistory());
  }, []);

  useEffect(() => {
    setFgHexDraft(config.fgColor);
  }, [config.fgColor]);

  useEffect(() => {
    setBgHexDraft(config.bgColor);
  }, [config.bgColor]);

  const waLink = useMemo(
    () =>
      buildWaLink({
        country: config.country,
        rawPhone: config.rawPhone,
        message: config.message,
      }),
    [config.country, config.rawPhone, config.message]
  );

  const effectivePrintConfig = useMemo(() => resolveEffectivePrintConfig(config), [config]);

  const contrast = useMemo(
    () => evaluateQrContrast(effectivePrintConfig.fgColor, effectivePrintConfig.bgColor),
    [effectivePrintConfig.fgColor, effectivePrintConfig.bgColor]
  );

  const eccLevel = useMemo(() => getEffectiveEccLevel(config), [config]);
  const activePrintSpec = useMemo(() => getPrintSpec(config.printSize), [config.printSize]);
  const scanDistance = useMemo(() => getRecommendedScanDistance(config), [config]);

  const showPhoneError =
    !waLink.isValid && !waLink.isEmpty && (phoneTouched || config.rawPhone.length >= 12);

  const activeQrData = waLink.isValid && waLink.waUrl ? waLink.waUrl : null;
  const activeFormattedPhone =
    waLink.isValid && waLink.formattedInternational ? waLink.formattedInternational : null;

  const updateConfig = <K extends keyof QrStudioConfig>(key: K, value: QrStudioConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handlePhoneChange = (rawValue: string) => {
    if (rawValue.trim().startsWith("+")) {
      const sanitizedInternational = sanitizePhoneInput(rawValue);
      const parsed = parsePhoneNumberFromString(`+${sanitizedInternational}`);
      const inferredCountry = parsed?.isValid() ? parsed.country : undefined;
      if (inferredCountry) {
        setConfig((prev) => ({
          ...prev,
          rawPhone: `+${sanitizedInternational}`,
          country: inferredCountry,
        }));
        return;
      }
      updateConfig("rawPhone", `+${sanitizedInternational}`);
    } else {
      updateConfig("rawPhone", sanitizePhoneInput(rawValue));
    }
  };

  const handleCopyLink = async () => {
    if (!waLink.waUrl) return;
    try {
      await navigator.clipboard.writeText(waLink.waUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setExportError("Clipboard permission was denied by the browser.");
    }
  };

  const handleHexChange = (channel: "fgColor" | "bgColor", raw: string) => {
    if (channel === "fgColor") setFgHexDraft(raw);
    else setBgHexDraft(raw);

    const normalized = normalizeHex(raw);
    if (normalized) {
      updateConfig(channel, normalized);
    }
  };

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setConfig((prev) => ({
          ...prev,
          centerBadge: "logo",
          customLogoDataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExport = async (kind: "png" | "svg" | "pdf") => {
    if (!waLink.isValid || !waLink.waUrl || !waLink.digitsOnly || !waLink.formattedInternational) {
      return;
    }
    setExportError(null);
    setExportBusy(kind);
    try {
      const payload = {
        data: waLink.waUrl,
        digitsOnly: waLink.digitsOnly,
        formattedPhone: waLink.formattedInternational,
        config,
      };
      if (kind === "png") await exportQrPng(payload);
      else if (kind === "svg") await exportQrSvg(payload);
      else await exportQrPdf(payload);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed. Please try again.");
    } finally {
      setExportBusy(null);
    }
  };

  const handleSavePreset = () => {
    if (!waLink.isValid || !waLink.e164 || !waLink.formattedInternational || !waLink.waUrl) {
      return;
    }
    const displayName =
      config.outputMode === "card"
        ? config.cardServiceLine.trim() || config.cardTitle.trim() || waLink.formattedInternational
        : waLink.formattedInternational;

    const { items, storageOk } = savePresetToHistory({
      e164: waLink.e164,
      formattedPhone: waLink.formattedInternational,
      waUrl: waLink.waUrl,
      displayName,
      eccLevel,
      config,
    });

    if (!storageOk) {
      setExportError("Preset could not be saved because browser storage is unavailable or full.");
      return;
    }

    setExportError(null);
    setPresets(items);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleLoadPreset = (preset: QrPreset) => {
    setConfig(preset.config);
    setPhoneTouched(true);
    setExportError(null);
  };

  const handleDeletePreset = (id: string) => {
    setPresets(deletePresetFromHistory(id));
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Compact Utilitarian Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex items-center gap-2">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect
                  x="2"
                  y="2"
                  width="9"
                  height="9"
                  rx="2"
                  stroke="var(--accent-wa)"
                  strokeWidth="2"
                />
                <rect x="5" y="5" width="3" height="3" rx="0.5" fill="var(--accent-wa)" />
                <rect
                  x="13"
                  y="2"
                  width="9"
                  height="9"
                  rx="2"
                  stroke="var(--text-primary)"
                  strokeWidth="2"
                />
                <rect x="16" y="5" width="3" height="3" rx="0.5" fill="var(--text-primary)" />
                <rect
                  x="2"
                  y="13"
                  width="9"
                  height="9"
                  rx="2"
                  stroke="var(--text-primary)"
                  strokeWidth="2"
                />
                <rect x="5" y="16" width="3" height="3" rx="0.5" fill="var(--text-primary)" />
                <rect x="13" y="13" width="4" height="4" rx="1" fill="var(--accent-wa)" />
                <rect x="18" y="18" width="4" height="4" rx="1" fill="var(--text-primary)" />
              </svg>
              <h1 className="text-base font-semibold text-[var(--text-primary)]">WaMark</h1>
            </div>

            <span className="hidden h-4 w-px bg-[var(--border-hairline)] sm:block" aria-hidden="true" />
            <span className="hidden truncate text-xs text-[var(--text-secondary)] sm:block">
              WhatsApp QR Code Studio
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] sm:px-2.5 sm:py-1.5 sm:text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-wa)]" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden min-[360px]:inline">100% Client-Side</span>
              <span className="sr-only min-[360px]:hidden">100% Client-Side</span>
            </span>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label={`Open saved presets history (${presets.length} saved)`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
            >
              <History className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
              <span>History</span>
              <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                {presets.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Workbench */}
      <main className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-start">
          {/* LEFT PANE: Configuration Workbench */}
          <div className="min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {/* STEP 1: Input & Link Engine */}
            <section aria-labelledby="step-1-heading" className="border-b border-[var(--border-hairline)] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                    01
                  </span>
                  <h2 id="step-1-heading" className="text-base font-semibold text-[var(--text-primary)]">
                    Input &amp; Link Engine
                  </h2>
                </div>
                {waLink.isValid && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-wa-border)] bg-[var(--accent-wa-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent-wa)]">
                    <Check className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    E.164 verified
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[148px_minmax(0,1fr)]">
                <div>
                  <label
                    htmlFor="country-code-btn"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Country code
                  </label>
                  <CountryCombobox
                    id="country-code-btn"
                    value={config.country}
                    onChange={(iso) => updateConfig("country", iso)}
                  />
                </div>

                <div>
                  <label
                    htmlFor={phoneInputId}
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    WhatsApp phone number
                  </label>
                  <div className="relative">
                    <input
                      id={phoneInputId}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      value={config.rawPhone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      onBlur={() => setPhoneTouched(true)}
                      aria-invalid={showPhoneError ? "true" : "false"}
                      aria-describedby={showPhoneError ? phoneErrorId : undefined}
                      placeholder="Enter WhatsApp number"
                      className="wm-field-input h-10 w-full rounded-lg pl-3 pr-9 font-mono text-sm tabular-nums placeholder:text-[var(--text-muted)]"
                    />
                    {config.rawPhone && (
                      <button
                        type="button"
                        onClick={() => {
                          updateConfig("rawPhone", "");
                          setPhoneTouched(false);
                        }}
                        aria-label="Clear phone number"
                        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-1.5 min-h-[20px]" aria-live="polite">
                {showPhoneError ? (
                  <p id={phoneErrorId} className="flex items-center gap-1.5 text-xs font-medium text-[var(--danger)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{waLink.errorMessage}</span>
                  </p>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    Spaces, hyphens, parentheses, and leading zeros are stripped automatically.
                  </p>
                )}
              </div>

              <div className="mt-4">
                <label
                  htmlFor={shopNameInputId}
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Your Name / Shop Name (optional)
                </label>
                <input
                  id={shopNameInputId}
                  type="text"
                  maxLength={65}
                  value={config.cardServiceLine}
                  onChange={(e) => updateConfig("cardServiceLine", e.target.value)}
                  placeholder="e.g., Rahul Studio or Cafe Aroma"
                  className="wm-field-input h-10 w-full rounded-lg px-3 text-sm placeholder:text-[var(--text-muted)]"
                />
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor={messageInputId}
                    className="text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Pre-filled message (optional)
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {config.message.length} / {MAX_MESSAGE_CHARS}
                  </span>
                </div>

                <textarea
                  id={messageInputId}
                  rows={3}
                  maxLength={MAX_MESSAGE_CHARS}
                  value={config.message}
                  onChange={(e) => updateConfig("message", e.target.value)}
                  placeholder="Hello, I would like to inquire about..."
                  className="wm-field-input min-h-[84px] w-full resize-y rounded-lg px-3 py-2 text-sm leading-relaxed placeholder:text-[var(--text-muted)]"
                />

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {MESSAGE_TEMPLATES.map((tpl) => {
                    const isSelected = config.message === tpl.text;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => updateConfig("message", isSelected ? "" : tpl.text)}
                        className={`inline-flex min-h-[30px] items-center rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                          isSelected
                            ? "border-[var(--accent-wa-border)] bg-[var(--accent-wa-soft)] text-[var(--accent-wa)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Generated WhatsApp link
                  </span>
                  {waLink.formattedInternational && (
                    <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                      {waLink.formattedInternational}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <p
                      className={`truncate font-mono text-xs ${
                        waLink.waUrl ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
                      }`}
                      title={waLink.waUrl ?? "https://wa.me/<country-code><number>"}
                    >
                      {waLink.waUrl ?? "https://wa.me/<country-code><number>"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={!waLink.isValid}
                      onClick={handleCopyLink}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {copiedLink ? (
                        <Check className="wm-confirm-pop h-3.5 w-3.5 text-[var(--accent-wa)]" strokeWidth={1.5} aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <span aria-live="polite">{copiedLink ? "Copied" : "Copy link"}</span>
                    </button>

                    <a
                      href={waLink.isValid && waLink.waUrl ? waLink.waUrl : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={!waLink.isValid}
                      onClick={(e) => {
                        if (!waLink.isValid) e.preventDefault();
                      }}
                      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                        waLink.isValid
                          ? "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                          : "cursor-not-allowed border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] opacity-55"
                      }`}
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Test in WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
            </section>

            {/* STEP 2: Precision QR Customization */}
            <section aria-labelledby="step-2-heading" className="border-b border-[var(--border-hairline)] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                    02
                  </span>
                  <h2 id="step-2-heading" className="text-[15px] font-semibold text-[var(--text-primary)] sm:text-base">
                    Precision QR Customization
                  </h2>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                  ECC <span className="font-mono">{eccLevel}</span> ({eccLevel === "H" ? "30%" : "15%"})
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Module dot style
                  </span>
                  <SegmentedControl<QrDotStyle>
                    label="Module dot style"
                    value={config.dotStyle}
                    onChange={(val) => updateConfig("dotStyle", val)}
                    options={[
                      { value: "square", label: "Square" },
                      { value: "rounded", label: "Rounded" },
                      { value: "dots", label: "Dots" },
                    ]}
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Corner finder style
                  </span>
                  <SegmentedControl<QrCornerStyle>
                    label="Corner finder style"
                    value={config.cornerStyle}
                    onChange={(val) => updateConfig("cornerStyle", val)}
                    options={[
                      { value: "square", label: "Square" },
                      { value: "extra-rounded", label: "Rounded" },
                      { value: "dot", label: "Dot" },
                    ]}
                  />
                </div>
              </div>

              {config.outputMode === "raw" ? (
                <>
                  {/* Quiet-zone Slider in Raw QR Only mode */}
                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor={quietZoneId}
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Quiet-zone margin (min 14% enforced)
                      </label>
                      <span className="text-xs font-medium tabular-nums text-[var(--text-primary)]">
                        <span className="font-mono">{config.quietZone}</span> px
                      </span>
                    </div>
                    <input
                      id={quietZoneId}
                      type="range"
                      min={10}
                      max={40}
                      step={2}
                      value={config.quietZone}
                      onChange={(e) => updateConfig("quietZone", Number(e.target.value))}
                      className="wm-range"
                    />
                  </div>

                  {/* Color & Scannability Guard in Raw QR Only mode */}
                  <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Color &amp; scannability guard
                      </span>
                      {contrast.status === "scan-safe" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent-wa-border)] bg-[var(--accent-wa-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent-wa)]">
                          <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span className="font-mono tabular-nums">{contrast.headline}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--warning-border)] bg-[var(--warning-soft)] px-2 py-0.5 text-xs font-medium text-[var(--warning)]">
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span className="font-mono tabular-nums">{contrast.ratioLabel}</span>
                        </span>
                      )}
                    </div>

                    <div className="mb-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                      {CURATED_SWATCHES.map((swatch) => {
                        const isActive =
                          config.fgColor.toUpperCase() === swatch.fg &&
                          config.bgColor.toUpperCase() === swatch.bg;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            onClick={() => {
                              setConfig((prev) => ({
                                ...prev,
                                fgColor: swatch.fg,
                                bgColor: swatch.bg,
                              }));
                            }}
                            aria-label={`Apply ${swatch.label} color palette`}
                            aria-pressed={isActive}
                            className={`inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors duration-150 ${
                              isActive
                                ? "border-[var(--text-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
                            }`}
                          >
                            <span
                              className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border border-[var(--border-hairline)]"
                              style={{ backgroundColor: swatch.bg }}
                              aria-hidden="true"
                            >
                              <span
                                className="h-2 w-2 rounded-[1px]"
                                style={{ backgroundColor: swatch.fg }}
                              />
                            </span>
                            <span className="truncate">{swatch.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={fgHexId}
                          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Foreground (modules)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Foreground color picker"
                            value={config.fgColor}
                            onChange={(e) => updateConfig("fgColor", e.target.value.toUpperCase())}
                            className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] p-1"
                          />
                          <input
                            id={fgHexId}
                            type="text"
                            maxLength={7}
                            value={fgHexDraft}
                            onChange={(e) => handleHexChange("fgColor", e.target.value)}
                            onBlur={() => setFgHexDraft(config.fgColor)}
                            className="wm-field-input h-10 w-full rounded-lg px-3 font-mono text-sm"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={bgHexId}
                          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Background (quiet zone)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Background color picker"
                            value={config.bgColor}
                            onChange={(e) => updateConfig("bgColor", e.target.value.toUpperCase())}
                            className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] p-1"
                          />
                          <input
                            id={bgHexId}
                            type="text"
                            maxLength={7}
                            value={bgHexDraft}
                            onChange={(e) => handleHexChange("bgColor", e.target.value)}
                            onBlur={() => setBgHexDraft(config.bgColor)}
                            className="wm-field-input h-10 w-full rounded-lg px-3 font-mono text-sm"
                          />
                        </div>
                      </div>
                    </div>

                    {contrast.status !== "scan-safe" && (
                      <div
                        role="alert"
                        className="wm-pop-in mt-3 flex flex-col justify-between gap-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--warning)]">
                            {contrast.headline}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {contrast.detail}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setConfig((prev) => ({
                              ...prev,
                              fgColor: contrast.suggestedFg,
                              bgColor: contrast.suggestedBg,
                            }));
                          }}
                          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-wa)] px-3 text-xs font-medium text-[var(--accent-wa-ink)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--accent-wa-hover)]"
                        >
                          <Wand2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          Fix Contrast
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Standee colors and 10% quiet zone are locked to the curated print theme.
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-wa)]">
                    <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span className="font-mono tabular-nums">{contrast.headline}</span>
                  </span>
                </div>
              )}

              {/* Center Badge */}
              <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Center badge
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    {eccLevel === "H"
                      ? "ECC raised to H (30%) for logo clearance"
                      : "Standard ECC M (15%)"}
                  </span>
                </div>

                <SegmentedControl<CenterBadgeMode>
                  label="Center badge mode"
                  value={config.centerBadge}
                  onChange={(val) => updateConfig("centerBadge", val)}
                  options={[
                    { value: "none", label: "None" },
                    { value: "whatsapp", label: "WhatsApp Icon" },
                    { value: "logo", label: "Upload Logo" },
                  ]}
                />

                {config.centerBadge === "logo" && (
                  <div className="wm-pop-in mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-[var(--border-control)] bg-[var(--bg-canvas)] p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {config.customLogoDataUrl ? (
                        <img
                          src={config.customLogoDataUrl}
                          alt="Uploaded center logo"
                          className="h-10 w-10 shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] object-contain p-1"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                          <ImageIcon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {config.customLogoDataUrl ? "Custom logo active" : "Choose a local PNG, JPG, or SVG"}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Processed locally in browser memory
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={logoInputRef}
                        id={logoUploadId}
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                      <label
                        htmlFor={logoUploadId}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
                      >
                        <Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        {config.customLogoDataUrl ? "Replace" : "Choose file"}
                      </label>

                      {config.customLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            updateConfig("customLogoDataUrl", null);
                            if (logoInputRef.current) logoInputRef.current.value = "";
                          }}
                          aria-label="Remove uploaded logo"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* STEP 3: Shopfront & Counter Print Studio */}
            <section aria-labelledby="step-3-heading" className="p-5 sm:p-6">
              <div className="mb-4 flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                    03
                  </span>
                  <h2 id="step-3-heading" className="text-base font-semibold text-[var(--text-primary)]">
                    Shopfront &amp; Counter Print Studio
                  </h2>
                </div>

                <div className="w-full">
                  <SegmentedControl<StudioOutputMode>
                    label="Output studio mode"
                    value={config.outputMode}
                    onChange={(val) => updateConfig("outputMode", val)}
                    gridTemplateColumns="minmax(0, 1.28fr) minmax(0, 0.72fr)"
                    options={[
                      { value: "card", label: "Shopfront Standee" },
                      { value: "raw", label: "Raw QR Only" },
                    ]}
                  />
                </div>
              </div>

              {config.outputMode === "card" ? (
                <div className="wm-pop-in space-y-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
                  {/* Camera-Optimized Export Presets */}
                  <div>
                    <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                      Standee &amp; phone scan presets
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Standee and phone scan presets"
                      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                    >
                      {PRINT_SIZE_LIST.map((spec) => {
                        const active = config.printSize === spec.id;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => updateConfig("printSize", spec.id as PrintSizePreset)}
                            className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ${
                              active
                                ? "border-[var(--accent-wa)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent-wa)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]"
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {spec.label}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                                {spec.dimensionLabel}
                              </span>
                            </div>
                            <span className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                              {spec.useCase}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3 Curated Print Themes */}
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                      Curated print theme
                    </span>
                    <SegmentedControl<PrintTheme>
                      label="Curated print theme"
                      value={config.printTheme}
                      onChange={(val) => updateConfig("printTheme", val)}
                      stackOnMobile
                      options={[
                        { value: "editorial-sage", label: "Editorial Sage" },
                        { value: "whatsapp-signal", label: "WhatsApp Signal" },
                        { value: "bw-laser", label: "B&W Laser Safe" },
                      ]}
                    />
                  </div>

                  {/* Standee Copy Fields */}
                  <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3">
                    <div>
                      <label
                        htmlFor={cardTitleId}
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Headline / greeting
                      </label>
                      <input
                        id={cardTitleId}
                        type="text"
                        maxLength={60}
                        value={config.cardTitle}
                        onChange={(e) => updateConfig("cardTitle", e.target.value)}
                        placeholder="Chat with us on WhatsApp"
                        className="wm-field-input h-10 w-full rounded-lg px-3 text-sm font-medium placeholder:text-[var(--text-muted)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={cardSubtitleId}
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Subtitle
                      </label>
                      <input
                        id={cardSubtitleId}
                        type="text"
                        maxLength={85}
                        value={config.cardSubtitle}
                        onChange={(e) => updateConfig("cardSubtitle", e.target.value)}
                        placeholder="Scan the QR code to message us directly."
                        className="wm-field-input h-10 w-full rounded-lg px-3 text-sm placeholder:text-[var(--text-muted)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={cardServiceLineId}
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Display name on card (optional)
                      </label>
                      <input
                        id={cardServiceLineId}
                        type="text"
                        maxLength={65}
                        value={config.cardServiceLine}
                        onChange={(e) => updateConfig("cardServiceLine", e.target.value)}
                        placeholder="e.g., Rahul Studio or Cafe Aroma"
                        className="wm-field-input h-10 w-full rounded-lg px-3 text-sm placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                  </div>

                  {/* Standee Toggles */}
                  <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                    <label
                      htmlFor={cardShowPhoneId}
                      className="flex min-h-[28px] cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      <input
                        id={cardShowPhoneId}
                        type="checkbox"
                        checked={config.cardShowPhone}
                        onChange={(e) => updateConfig("cardShowPhone", e.target.checked)}
                        className="h-4 w-4 rounded border-[var(--border-control)] accent-[var(--accent-wa)]"
                      />
                      <span>Show verified phone number below QR frame</span>
                    </label>

                    <label
                      htmlFor={cardShowScanStepsId}
                      className="flex min-h-[28px] cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      <input
                        id={cardShowScanStepsId}
                        type="checkbox"
                        checked={config.cardShowScanSteps}
                        onChange={(e) => updateConfig("cardShowScanSteps", e.target.checked)}
                        className="h-4 w-4 rounded border-[var(--border-control)] accent-[var(--accent-wa)]"
                      />
                      <span>Show 3-column bottom trust band</span>
                    </label>

                    {config.printSize !== "phone" && (
                      <label
                        htmlFor={cardCropMarksId}
                        className="flex min-h-[28px] cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--text-primary)]"
                      >
                        <input
                          id={cardCropMarksId}
                          type="checkbox"
                          checked={config.cardIncludeCropMarks}
                          onChange={(e) => updateConfig("cardIncludeCropMarks", e.target.checked)}
                          className="h-4 w-4 rounded border-[var(--border-control)] accent-[var(--accent-wa)]"
                        />
                        <span>Include 6 mm corner trim marks on PNG and PDF export</span>
                      </label>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs text-[var(--text-secondary)]">
                  <Printer className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                  <p className="leading-relaxed">
                    Switch to Shopfront Standee for acrylic A5/A4/A6 print standees and 9:16 UPI-style phone scan cards with camera-locked whitespace.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT PANE: Sticky Live Preview, Physical Print & Export Stage */}
          <aside className="min-w-0 lg:sticky lg:top-[76px]">
            <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <LiveQrPreview
                data={activeQrData}
                formattedPhone={activeFormattedPhone}
                isLiveNumber={waLink.isValid}
                config={config}
              />

              {/* Technical Readout Strip */}
              <div className="grid grid-cols-2 gap-px border-t border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-4">
                <div className="bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <span className="block text-[11px] text-[var(--text-muted)]">E.164 status</span>
                  <span
                    className={`mt-0.5 block font-mono text-xs font-medium ${
                      waLink.isValid
                        ? "text-[var(--accent-wa)]"
                        : waLink.isEmpty
                          ? "text-[var(--text-secondary)]"
                          : "text-[var(--danger)]"
                    }`}
                  >
                    {waLink.isValid ? "Valid" : waLink.isEmpty ? "Pending" : "Invalid"}
                  </span>
                </div>

                <div className="bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <span className="block text-[11px] text-[var(--text-muted)]">ECC level</span>
                  <span className="mt-0.5 block font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                    {eccLevel} ({eccLevel === "H" ? "30%" : "15%"})
                  </span>
                </div>

                <div className="bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <span className="block text-[11px] text-[var(--text-muted)]">Contrast ratio</span>
                  <span
                    className={`mt-0.5 block font-mono text-xs font-medium tabular-nums ${
                      contrast.status === "scan-safe"
                        ? "text-[var(--accent-wa)]"
                        : "text-[var(--warning)]"
                    }`}
                  >
                    {contrast.ratioLabel}
                  </span>
                </div>

                <div className="bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <span className="block text-[11px] text-[var(--text-muted)]">Scan distance</span>
                  <span className="mt-0.5 block font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                    {scanDistance}
                  </span>
                </div>
              </div>

              {/* Export Actions */}
              <div className="border-t border-[var(--border-hairline)] p-5">
                <button
                  type="button"
                  disabled={!waLink.isValid || exportBusy !== null}
                  onClick={() => handleExport("png")}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-wa)] px-4 text-sm font-medium text-[var(--accent-wa-ink)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--accent-wa-hover)] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <Download className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    {exportBusy === "png"
                      ? "Rendering PNG..."
                      : config.outputMode === "card"
                        ? "Download PNG"
                        : "Download Raw PNG (1024px)"}
                  </span>
                </button>

                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={!waLink.isValid || exportBusy !== null}
                    onClick={() => handleExport("svg")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{exportBusy === "svg" ? "Exporting..." : "Download SVG"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!waLink.isValid || exportBusy !== null}
                    onClick={() => handleExport("pdf")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <FileText className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
                    <span>{exportBusy === "pdf" ? "Building..." : "Download Print PDF"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!waLink.isValid}
                    onClick={handleSavePreset}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {savedFeedback ? (
                      <BookmarkCheck className="wm-confirm-pop h-3.5 w-3.5 text-[var(--accent-wa)]" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <BookmarkPlus className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span aria-live="polite">{savedFeedback ? "Saved" : "Save to History"}</span>
                  </button>
                </div>

                <div className="mt-2.5 min-h-[20px]" aria-live="polite">
                  {exportError ? (
                    <p className="text-xs font-medium text-[var(--danger)]">{exportError}</p>
                  ) : !waLink.isValid ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      Enter a valid WhatsApp phone number to enable lossless PNG, SVG, and PDF exports.
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      {config.outputMode === "card"
                        ? `${activePrintSpec.label}: lossless PNG (${activePrintSpec.pxWidth} x ${activePrintSpec.pxHeight} px) and exact ${activePrintSpec.widthMm} x ${activePrintSpec.heightMm} mm PDF.`
                        : "Raw QR Only: lossless 1024 x 1024 px PNG and SVG with mandatory 14% white quiet zone."}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <HistoryDrawer
        open={historyOpen}
        presets={presets}
        onClose={() => setHistoryOpen(false)}
        onLoadPreset={handleLoadPreset}
        onDeletePreset={handleDeletePreset}
      />
    </div>
  );
}
