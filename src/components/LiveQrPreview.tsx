"use client";

import { useEffect, useRef } from "react";
import type QRCodeStyling from "qr-code-styling";
import { MessageCircle, QrCode, ScanLine, ShieldCheck } from "lucide-react";
import type { QrStudioConfig } from "@/lib/history";
import {
  getPrintSpec,
  getStageDimensionBadge,
  RAW_QR_QUIET_ZONE_RATIO,
  resolveEffectivePrintConfig,
  resolveStandeeColors,
  STANDEE_TRUST_COLUMNS,
} from "@/lib/print-poster";
import { buildQrStylingOptions } from "@/lib/qr-export";

interface LiveQrPreviewProps {
  data: string | null;
  formattedPhone: string | null;
  isLiveNumber: boolean;
  config: QrStudioConfig;
}

function WhatsAppLineGlyph({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.4 8.6c.2-.3.5-.3.7-.3h.4c.15 0 .35.05.45.35.15.35.5 1.25.55 1.35.05.1.05.2 0 .35-.05.1-.1.2-.2.3-.1.1-.2.2-.3.3-.1.1-.2.2-.1.4.15.2.55.9 1.2 1.45.8.7 1.45.95 1.65 1.05.2.1.32.08.45-.05.12-.12.52-.6.66-.8.15-.2.28-.16.46-.1.18.06 1.18.55 1.38.65.2.1.34.15.38.24.05.1.05.5-.12 1-.18.5-.9.92-1.45 1.02-.38.08-.88.14-2.54-.54-2.14-.88-3.52-3.02-3.62-3.16-.1-.14-.86-1.14-.86-2.18 0-1.04.54-1.54.74-1.76Z"
        fill={color}
      />
    </svg>
  );
}

function TrustStepIcon({
  kind,
  color,
}: {
  kind: "shield" | "chat" | "scan";
  color: string;
}) {
  if (kind === "shield") {
    return (
      <ShieldCheck
        className="h-3.5 w-3.5 shrink-0"
        style={{ color }}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    );
  }
  if (kind === "chat") {
    return (
      <MessageCircle
        className="h-3.5 w-3.5 shrink-0"
        style={{ color }}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    );
  }
  return (
    <ScanLine
      className="h-3.5 w-3.5 shrink-0"
      style={{ color }}
      strokeWidth={1.5}
      aria-hidden="true"
    />
  );
}

export function LiveQrPreview({
  data,
  formattedPhone,
  isLiveNumber,
  config,
}: LiveQrPreviewProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const qrInstanceRef = useRef<QRCodeStyling | null>(null);
  const attachedMountRef = useRef<HTMLDivElement | null>(null);
  const previousStyleSignatureRef = useRef<string | null>(null);

  const isCard = config.outputMode === "card";
  const spec = getPrintSpec(config.printSize);
  const isPhone = isCard && spec.id === "phone";
  const standeeColors = resolveStandeeColors(config);
  const effectiveConfig = resolveEffectivePrintConfig(config);
  const dimensionBadge = getStageDimensionBadge(config);

  const qrConfigForMount = isCard
    ? { ...effectiveConfig, quietZone: 0 }
    : {
        ...effectiveConfig,
        quietZone: Math.max(
          effectiveConfig.quietZone,
          Math.round(300 * RAW_QR_QUIET_ZONE_RATIO)
        ),
      };
  const previewSize = isCard ? (isPhone ? 180 : 200) : 256;

  const styleSignature = [
    qrConfigForMount.dotStyle,
    qrConfigForMount.cornerStyle,
    qrConfigForMount.quietZone,
    qrConfigForMount.fgColor,
    qrConfigForMount.bgColor,
    qrConfigForMount.centerBadge,
    qrConfigForMount.customLogoDataUrl ? qrConfigForMount.customLogoDataUrl.length : 0,
    qrConfigForMount.outputMode,
    qrConfigForMount.printSize,
    qrConfigForMount.printTheme,
    previewSize,
  ].join("|");

  useEffect(() => {
    if (!isLiveNumber || !data) {
      qrInstanceRef.current = null;
      attachedMountRef.current = null;
      previousStyleSignatureRef.current = null;
      if (mountRef.current) {
        mountRef.current.innerHTML = "";
      }
      return;
    }

    const resolvedData = data;
    let cancelled = false;
    const shouldAnimate =
      previousStyleSignatureRef.current !== null &&
      previousStyleSignatureRef.current !== styleSignature;
    previousStyleSignatureRef.current = styleSignature;

    async function syncQr() {
      const { default: QRCodeStylingCtor } = await import("qr-code-styling");
      if (cancelled || !mountRef.current) return;

      const options = buildQrStylingOptions({
        data: resolvedData,
        config: qrConfigForMount,
        size: previewSize,
        drawType: "svg",
        monochromeBadge: isCard && standeeColors.monochromeBadge,
      });

      const needsAttach =
        !qrInstanceRef.current ||
        attachedMountRef.current !== mountRef.current ||
        mountRef.current.childElementCount === 0;

      if (needsAttach) {
        const instance = new QRCodeStylingCtor(options);
        qrInstanceRef.current = instance;
        attachedMountRef.current = mountRef.current;
        mountRef.current.innerHTML = "";
        instance.append(mountRef.current);
      } else {
        qrInstanceRef.current?.update(options);
      }

      const svgEl = mountRef.current?.querySelector("svg");
      if (svgEl && !svgEl.getAttribute("viewBox")) {
        svgEl.setAttribute("viewBox", `0 0 ${previewSize} ${previewSize}`);
      }

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (shouldAnimate && !reduceMotion && mountRef.current) {
        mountRef.current.animate(
          [
            { opacity: 0.68, transform: "scale(0.992)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          { duration: 160, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
      }
    }

    void syncQr();

    return () => {
      cancelled = true;
    };
  }, [
    data,
    isLiveNumber,
    qrConfigForMount,
    previewSize,
    styleSignature,
    isCard,
    standeeColors.monochromeBadge,
  ]);

  const displayHeadline = config.cardTitle.trim() || "Chat with us on WhatsApp";
  const displaySubtitle =
    config.cardSubtitle.trim() || "Scan the QR code to message us directly.";
  const displaySignoff = config.cardServiceLine.trim();

  return (
    <div className="wm-stage-grid relative flex w-full flex-col items-center justify-center px-4 py-5 sm:px-7 sm:py-6">
      {/* Top Physical Dimension & Payload Callout Bar */}
      <div className="mb-4 flex w-full flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium ${
            isLiveNumber
              ? "border-[var(--accent-wa-border)] bg-[var(--accent-wa-soft)] text-[var(--accent-wa)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
          }`}
        >
          <QrCode className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          {isLiveNumber ? "Live E.164 payload" : "Awaiting WhatsApp number"}
        </span>

        <div className="inline-flex items-center divide-x divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)]">
          <span className="px-2 py-1 text-[var(--text-primary)]">{dimensionBadge.code}</span>
          <span className="px-2 py-1 font-mono tabular-nums">{dimensionBadge.dimensionsMm}</span>
          <span className="px-2 py-1 text-[var(--accent-wa)]">{dimensionBadge.dpiLabel}</span>
        </div>
      </div>

      {/* Live Output Sheet */}
      {isCard && isPhone ? (
        /* PHONE SCREEN CARD (9:16 UPI-STYLE: 14% top & 14% bottom safe zones, 54% screen-width QR) */
        <div
          data-testid="standee-preview-sheet"
          className="wm-card-shadow relative flex w-full max-w-[292px] flex-col justify-center overflow-hidden rounded-2xl border border-[var(--border-hairline)] px-[6%] py-[14%] transition-[transform,opacity] duration-150"
          style={{
            aspectRatio: "9 / 16",
            backgroundColor: standeeColors.phoneBackdrop,
          }}
        >
          <div
            className="flex h-full w-full flex-col overflow-hidden rounded-2xl shadow-sm"
            style={{
              backgroundColor: standeeColors.phoneCardBg,
              border: `1.5px solid ${standeeColors.phoneCardBorder}`,
            }}
          >
            <div className="flex flex-1 flex-col items-center justify-between px-4 py-4 text-center">
              <div className="flex flex-col items-center">
                <WhatsAppLineGlyph
                  color={standeeColors.topIconColor}
                  className="h-5 w-5 shrink-0"
                />
                <p
                  className="mt-2 line-clamp-2 text-[15px] font-semibold leading-tight"
                  style={{ color: standeeColors.headlineColor }}
                >
                  {displayHeadline}
                </p>
                <p
                  className="mt-1 line-clamp-2 text-[10px] leading-snug"
                  style={{ color: standeeColors.subtitleColor }}
                >
                  {displaySubtitle}
                </p>
              </div>

              {/* 54% of 9:16 screen width = 61.36% of 88%-wide card */}
              <div
                className="flex aspect-square w-[61.36%] items-center justify-center overflow-hidden rounded-xl"
                style={{
                  backgroundColor: standeeColors.qrInteriorBg,
                  border: `2px solid ${standeeColors.qrFrameBorder}`,
                  padding: "10%",
                }}
              >
                {isLiveNumber && data ? (
                  <div
                    ref={mountRef}
                    role="img"
                    aria-label="Live WhatsApp QR code"
                    className="flex h-full w-full items-center justify-center [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                  />
                ) : (
                  <div
                    data-testid="qr-empty-state"
                    className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center"
                  >
                    <QrCode
                      className="h-6 w-6 shrink-0 opacity-60"
                      style={{ color: standeeColors.topIconColor }}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <p
                      className="text-[9.5px] font-medium leading-snug"
                      style={{ color: standeeColors.subtitleColor }}
                    >
                      Enter your WhatsApp number to generate your QR
                    </p>
                  </div>
                )}
              </div>

              {(isLiveNumber && config.cardShowPhone && formattedPhone) || displaySignoff ? (
                <div className="flex flex-col items-center">
                  {isLiveNumber && config.cardShowPhone && formattedPhone && (
                    <p
                      className="font-mono text-[11px] font-semibold tabular-nums"
                      style={{ color: standeeColors.phoneTextColor }}
                    >
                      {formattedPhone}
                    </p>
                  )}
                  {displaySignoff && (
                    <p
                      className={`truncate text-[9.5px] font-medium ${
                        isLiveNumber && config.cardShowPhone && formattedPhone ? "mt-0.5" : ""
                      }`}
                      style={{ color: standeeColors.signoffColor }}
                    >
                      {displaySignoff}
                    </p>
                  )}
                </div>
              ) : (
                <div aria-hidden="true" />
              )}
            </div>

            {config.cardShowScanSteps && (
              <div
                className="grid h-[15%] shrink-0 grid-cols-3 items-center px-2 py-1"
                style={{
                  backgroundColor: standeeColors.bottomBandBg,
                  borderTop: standeeColors.bottomBandBorderTop
                    ? `1.5px solid ${standeeColors.bottomBandBorderTop}`
                    : "none",
                }}
              >
                {STANDEE_TRUST_COLUMNS.map((col) => (
                  <div
                    key={col.id}
                    className="flex flex-col items-center justify-center px-0.5 text-center"
                  >
                    <TrustStepIcon kind={col.id} color={standeeColors.bottomIconColor} />
                    <span
                      className="mt-0.5 w-full text-[7px] font-semibold leading-tight"
                      style={{ color: standeeColors.bottomTitleColor }}
                    >
                      {col.title}
                    </span>
                    <span
                      className="w-full text-[6px] leading-tight"
                      style={{ color: standeeColors.bottomSubtitleColor }}
                    >
                      {col.subtitle}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : isCard ? (
        /* PHYSICAL COUNTER STANDEE / POSTER / BILLING CARD (A5 / A4 / A6: 48% QR width, 26% side margins) */
        <div
          data-testid="standee-preview-sheet"
          className="wm-card-shadow relative flex w-full max-w-[364px] flex-col overflow-hidden rounded-lg border border-[var(--border-hairline)] transition-[transform,opacity] duration-150"
          style={{
            aspectRatio: `${spec.widthMm} / ${spec.heightMm}`,
            backgroundColor: standeeColors.canvasBg,
          }}
        >
          {/* Optional 6 mm Corner Trim Marks */}
          {config.cardIncludeCropMarks && (
            <div className="pointer-events-none absolute inset-[3.4%]" aria-hidden="true">
              <span
                className="absolute -left-1.5 top-0 h-[1.5px] w-3"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -top-1.5 left-0 h-3 w-[1.5px]"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -right-1.5 top-0 h-[1.5px] w-3"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -top-1.5 right-0 h-3 w-[1.5px]"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -left-1.5 bottom-0 h-[1.5px] w-3"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -bottom-1.5 left-0 h-3 w-[1.5px]"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -right-1.5 bottom-0 h-[1.5px] w-3"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
              <span
                className="absolute -bottom-1.5 right-0 h-3 w-[1.5px]"
                style={{ backgroundColor: standeeColors.cropMarkColor }}
              />
            </div>
          )}

          {/* Top Padding 8% + 1. Icon Badge 8% */}
          <div className="flex h-[16%] shrink-0 items-end justify-center pb-1 pt-[8%]">
            <WhatsAppLineGlyph
              color={standeeColors.topIconColor}
              className="h-5 w-5 shrink-0"
            />
          </div>

          {/* 2. Bold Shop / Action Headline (~12%) */}
          <div className="flex h-[12%] shrink-0 items-center justify-center px-[10%] text-center">
            <p
              className="line-clamp-2 break-words text-[17px] font-semibold leading-tight sm:text-[18px]"
              style={{ color: standeeColors.headlineColor }}
            >
              {displayHeadline}
            </p>
          </div>

          {/* 3. Short Subtitle (~6%) */}
          <div className="flex h-[6%] shrink-0 items-center justify-center px-[12%] text-center">
            <p
              className="line-clamp-2 text-[10px] leading-snug"
              style={{ color: standeeColors.subtitleColor }}
            >
              {displaySubtitle}
            </p>
          </div>

          {/* 4. Compact Centered QR Frame (~38% height, EXACTLY 48% width -> 26% calm side margins) */}
          <div className="flex h-[38%] min-h-0 shrink-0 items-center justify-center">
            <div
              className="flex aspect-square w-[48%] items-center justify-center overflow-hidden rounded-lg"
              style={{
                backgroundColor: standeeColors.qrInteriorBg,
                border: `2px solid ${standeeColors.qrFrameBorder}`,
                padding: "4.8%",
              }}
            >
              {isLiveNumber && data ? (
                <div
                  ref={mountRef}
                  role="img"
                  aria-label="Live WhatsApp QR code"
                  className="flex h-full w-full items-center justify-center [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                />
              ) : (
                <div
                  data-testid="qr-empty-state"
                  className="flex h-full w-full flex-col items-center justify-center gap-2 px-2 text-center"
                >
                  <QrCode
                    className="h-7 w-7 shrink-0 opacity-60"
                    style={{ color: standeeColors.topIconColor }}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <p
                    className="text-[10px] font-medium leading-snug"
                    style={{ color: standeeColors.subtitleColor }}
                  >
                    Enter your WhatsApp number to generate your QR
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 5. Verified Number & Closing Line (~10%) */}
          <div className="flex h-[10%] shrink-0 flex-col items-center justify-center px-[10%] text-center">
            {isLiveNumber && config.cardShowPhone && formattedPhone && (
              <p
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: standeeColors.phoneTextColor }}
              >
                {formattedPhone}
              </p>
            )}
            {displaySignoff && (
              <p
                className={`truncate text-[9.5px] font-medium ${
                  isLiveNumber && config.cardShowPhone && formattedPhone ? "mt-0.5" : ""
                }`}
                style={{ color: standeeColors.signoffColor }}
              >
                {displaySignoff}
              </p>
            )}
          </div>

          {/* Spacer ~2% */}
          <div className="h-[2%] shrink-0" aria-hidden="true" />

          {/* 6. Calm Bottom 3-Column Trust Band (~16%, full-width edge-to-edge) */}
          <div
            className="grid h-[16%] shrink-0 grid-cols-3 items-center px-[5%]"
            style={{
              backgroundColor: standeeColors.bottomBandBg,
              borderTop: standeeColors.bottomBandBorderTop
                ? `1.5px solid ${standeeColors.bottomBandBorderTop}`
                : "none",
            }}
          >
            {config.cardShowScanSteps &&
              STANDEE_TRUST_COLUMNS.map((col) => (
                <div
                  key={col.id}
                  className="flex flex-col items-center justify-center px-1 text-center"
                >
                  <TrustStepIcon kind={col.id} color={standeeColors.bottomIconColor} />
                  <span
                    className="mt-1 w-full truncate text-[8.5px] font-semibold leading-tight"
                    style={{ color: standeeColors.bottomTitleColor }}
                  >
                    {col.title}
                  </span>
                  <span
                    className="mt-0.5 w-full truncate text-[7.5px] leading-tight"
                    style={{ color: standeeColors.bottomSubtitleColor }}
                  >
                    {col.subtitle}
                  </span>
                </div>
              ))}
          </div>
        </div>
      ) : (
        /* RAW QR ONLY (1024x1024 with mandatory 14% white quiet zone) */
        <div className="wm-card-shadow rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 transition-[transform,opacity] duration-150">
          <div
            className="mx-auto flex items-center justify-center overflow-hidden rounded-xl"
            style={{
              backgroundColor: isLiveNumber ? effectiveConfig.bgColor : "var(--bg-canvas)",
              width: previewSize + 8,
              height: previewSize + 8,
              padding: 4,
            }}
          >
            {isLiveNumber && data ? (
              <div
                ref={mountRef}
                role="img"
                aria-label="Live WhatsApp QR code"
                className="flex items-center justify-center [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
              />
            ) : (
              <div
                data-testid="qr-empty-state"
                className="flex h-full w-full flex-col items-center justify-center gap-2.5 px-6 text-center"
              >
                <QrCode
                  className="h-8 w-8 shrink-0 text-[var(--accent-wa)] opacity-65"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p className="text-xs font-medium leading-relaxed text-[var(--text-secondary)]">
                  Enter your WhatsApp number to generate your QR
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
