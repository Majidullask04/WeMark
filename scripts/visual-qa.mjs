import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.WAMARK_URL ?? "http://localhost:3000";
const OUT = process.env.WAMARK_QA_OUT ?? path.resolve(`.qa/round${process.env.WAMARK_QA_ROUND ?? 1}`);
const round = Number(process.env.WAMARK_QA_ROUND ?? 1);

await mkdir(OUT, { recursive: true });

const viewports = [
  { name: "desktop-1440x900", width: 1440, height: 900 },
  { name: "laptop-1280x800", width: 1280, height: 800 },
  { name: "mobile-390x844", width: 390, height: 844 },
];

const consoleErrors = [];
const pageErrors = [];
const issues = [];
const artifacts = {};

function track(page, label) {
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(`[${label}] ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(`[${label}] ${err.message}`);
  });
}

async function measureOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const offenders = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = window.getComputedStyle(el);
      if (style.position === "fixed" && style.visibility === "hidden") continue;
      if (rect.right > window.innerWidth + 0.5 || rect.left < -0.5) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className && String(el.className).slice(0, 90)) || "",
          left: Math.round(rect.left * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
        });
      }
    }
    return {
      innerWidth: window.innerWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: body.scrollWidth,
      overflow: doc.scrollWidth > window.innerWidth + 0.5,
      offenders: offenders.slice(0, 12),
    };
  });
}

async function readPngSize(filePath) {
  const buffer = await readFile(filePath);
  if (buffer.length < 24) throw new Error("PNG too short");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function readPdfPageSize(filePath) {
  const buffer = await readFile(filePath);
  const text = buffer.toString("latin1");
  const match = text.match(
    /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/
  );
  if (!match) return null;
  return {
    width: Number(match[3]) - Number(match[1]),
    height: Number(match[4]) - Number(match[2]),
  };
}

const browser = await chromium.launch();

for (const vp of viewports) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    permissions: ["clipboard-read", "clipboard-write"],
    acceptDownloads: true,
  });
  const page = await context.newPage();
  track(page, vp.name);

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);

  if (vp.name === "mobile-390x844") {
    const privacy = page.locator("header").getByText("100% Client-Side").first();
    if (!(await privacy.isVisible())) issues.push(`${vp.name}: privacy badge not visible in header`);
  }

  const initialOverflow = await measureOverflow(page);
  if (initialOverflow.overflow) {
    issues.push(`${vp.name}: initial horizontal overflow ${JSON.stringify(initialOverflow)}`);
  }

  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-01-initial.png`), fullPage: true });

  // Invalid phone state: inline validation and graceful disabled exports.
  await page.getByLabel("WhatsApp phone number").fill("12345");
  await page.getByLabel("WhatsApp phone number").blur();
  await page.waitForTimeout(250);
  const inlineError = page.getByText(/too short|valid phone number/i).first();
  if (!(await inlineError.isVisible())) issues.push(`${vp.name}: invalid phone error not visible`);
  const pngButton = page.getByRole("button", { name: /Download PNG/ }).first();
  if (!(await pngButton.isDisabled())) issues.push(`${vp.name}: PNG export not disabled for invalid phone`);
  for (const label of ["Download SVG", "Download Print PDF", "Save to History"]) {
    if (!(await page.getByRole("button", { name: label }).isDisabled())) {
      issues.push(`${vp.name}: ${label} not disabled for invalid phone`);
    }
  }
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-02-invalid.png`), fullPage: true });

  // --- State 1: valid phone + pre-filled message ---
  const phone = page.getByLabel("WhatsApp phone number");
  await phone.fill("98765 43210");
  await page.getByLabel("Pre-filled message (optional)").fill(
    "Hello, I would like to check availability and place an order for 24 units. Please share pricing and delivery timelines."
  );
  await page.waitForTimeout(500);
  const url = await page.locator("p[title^='https://wa.me/']").first().getAttribute("title");
  if (!url || !url.includes("wa.me/919876543210?text=")) {
    issues.push(`${vp.name}: generated wa.me URL incorrect: ${url}`);
  }
  if (!(await page.getByText("E.164 verified").count())) {
    issues.push(`${vp.name}: E.164 verified badge missing`);
  }

  await page.getByRole("button", { name: "Copy link" }).click();
  await page.waitForTimeout(250);
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  if (!clipboard.includes("wa.me/919876543210")) issues.push(`${vp.name}: clipboard copy failed`);

  const state1Overflow = await measureOverflow(page);
  if (state1Overflow.overflow) {
    issues.push(`${vp.name}: state1 horizontal overflow ${JSON.stringify(state1Overflow)}`);
  }
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-03-valid.png`), fullPage: true });

  // Quiet-zone slider must honour the locked 10-40 range and update the readout.
  const quietZone = page.getByLabel("Quiet-zone margin");
  const quietMin = await quietZone.getAttribute("min");
  const quietMax = await quietZone.getAttribute("max");
  if (quietMin !== "10" || quietMax !== "40") {
    issues.push(`${vp.name}: quiet-zone range is ${quietMin}-${quietMax}, expected 10-40`);
  }
  await quietZone.fill("40");
  await page.waitForTimeout(200);
  if (!(await page.getByText("40 px", { exact: true }).count())) {
    issues.push(`${vp.name}: quiet-zone readout did not update to 40 px`);
  }
  await quietZone.fill("10");
  await page.waitForTimeout(200);
  if (!(await page.getByText("10 px", { exact: true }).count())) {
    issues.push(`${vp.name}: quiet-zone readout did not update to 10 px`);
  }
  await quietZone.fill("18");
  await page.waitForTimeout(250);

  // Raw PNG export must be exactly 2048x2048.
  try {
    const rawDownloadPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.getByRole("button", { name: /Download PNG \(2048px\)/ }).click();
    const rawDownload = await rawDownloadPromise;
    const rawTarget = path.join(OUT, `${round}-${vp.name}-raw-2048.png`);
    await rawDownload.saveAs(rawTarget);
    const size = await readPngSize(rawTarget);
    if (size.width !== 2048 || size.height !== 2048) {
      issues.push(`${vp.name}: raw PNG is ${size.width}x${size.height}, expected 2048x2048`);
    }
    artifacts[`${vp.name}-raw-png`] = `${size.width}x${size.height}`;
  } catch (error) {
    issues.push(`${vp.name}: raw PNG export failed: ${error.message}`);
  }

  // --- State 2: low contrast + fix ---
  await page.getByLabel("Foreground (modules)").fill("#B4B4B4");
  await page.getByLabel("Foreground (modules)").blur();
  await page.waitForTimeout(300);
  const contrastWarning = page
    .locator("[role='alert']")
    .filter({ hasText: /Low contrast|Inverted polarity/i });
  if ((await contrastWarning.count()) === 0) {
    issues.push(`${vp.name}: low contrast warning did not appear`);
  }
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-04-low-contrast.png`), fullPage: true });
  await page.getByRole("button", { name: "Fix Contrast" }).click();
  await page.waitForTimeout(400);
  if ((await contrastWarning.count()) > 0) issues.push(`${vp.name}: Fix Contrast did not clear warning`);
  if (!(await page.getByText(/Scan-Safe \(/).count())) {
    issues.push(`${vp.name}: Scan-Safe badge missing after fix`);
  }
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-05-contrast-fixed.png`), fullPage: true });

  // --- Center badge: ECC H is forced ---
  await page.getByRole("radio", { name: "WhatsApp Icon" }).click();
  await page.waitForTimeout(250);
  if (!(await page.getByText("ECC raised to H (30%) for logo clearance").count())) {
    issues.push(`${vp.name}: ECC H not forced with WhatsApp badge`);
  }
  const stageEcc = await page.locator("text=ECC level").locator("..").innerText();
  if (!stageEcc.includes("H")) issues.push(`${vp.name}: readout ECC not H: ${stageEcc}`);

  if (vp.name === "desktop-1440x900") {
    // Upload a local logo and confirm custom-logo + ECC H behavior.
    await page.getByRole("radio", { name: "Upload Logo" }).click();
    await page.locator("input[type=file]").setInputFiles({
      name: "logo.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="18" fill="#0F1412"/><circle cx="48" cy="48" r="22" fill="#16A34A"/></svg>'
      ),
    });
    await page.waitForTimeout(500);
    if (!(await page.getByText("Custom logo active").count())) {
      issues.push("desktop-1440x900: custom logo upload did not activate");
    }
    if (!(await page.getByText("ECC raised to H (30%) for logo clearance").count())) {
      issues.push("desktop-1440x900: ECC H not forced with uploaded logo");
    }
    await page.getByRole("radio", { name: "WhatsApp Icon" }).click();
  }

  // --- State 3: counter card with custom title ---
  await page.getByRole("radio", { name: "Counter Card" }).click();
  await page.waitForTimeout(350);
  await page.getByLabel("Business or display name").fill("MR. ELECTRICAL WORKS");
  await page.getByLabel("Subtitle / call to action").fill("Scan to chat on WhatsApp");
  await page.waitForTimeout(400);
  const cardOverflow = await measureOverflow(page);
  if (cardOverflow.overflow) {
    issues.push(`${vp.name}: card mode horizontal overflow ${JSON.stringify(cardOverflow)}`);
  }
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-06-counter-card.png`), fullPage: true });

  // --- Card exports ---
  const downloadResults = {};
  for (const [label, name] of [
    ["Download Card PNG", "png"],
    ["Download SVG", "svg"],
    ["Download Print PDF", "pdf"],
  ]) {
    try {
      const downloadPromise = page.waitForEvent("download", { timeout: 15000 });
      await page.getByRole("button", { name: label }).click();
      const download = await downloadPromise;
      const target = path.join(OUT, `${round}-${vp.name}-card-export.${name}`);
      await download.saveAs(target);
      downloadResults[name] = download.suggestedFilename();
    } catch (error) {
      issues.push(`${vp.name}: ${name} export failed: ${error.message}`);
    }
  }
  artifacts[`${vp.name}-card-exports`] = downloadResults;

  // Validate exported card artifacts: PNG dimensions, SVG content, A6 PDF page size.
  try {
    const cardPngSize = await readPngSize(
      path.join(OUT, `${round}-${vp.name}-card-export.png`)
    );
    if (cardPngSize.width !== 1600 || cardPngSize.height !== 2160) {
      issues.push(
        `${vp.name}: card PNG is ${cardPngSize.width}x${cardPngSize.height}, expected 1600x2160`
      );
    }
    artifacts[`${vp.name}-card-png`] = `${cardPngSize.width}x${cardPngSize.height}`;
  } catch (error) {
    issues.push(`${vp.name}: card PNG validation failed: ${error.message}`);
  }

  try {
    const cardSvg = await readFile(
      path.join(OUT, `${round}-${vp.name}-card-export.svg`),
      "utf8"
    );
    if (!cardSvg.includes("<svg") || !cardSvg.includes("MR. ELECTRICAL WORKS")) {
      issues.push(`${vp.name}: card SVG is missing expected vector content`);
    }
    if (/\b(NaN|undefined)\b/.test(cardSvg)) {
      issues.push(`${vp.name}: card SVG contains NaN or undefined`);
    }
    artifacts[`${vp.name}-card-svg-bytes`] = cardSvg.length;
  } catch (error) {
    issues.push(`${vp.name}: card SVG validation failed: ${error.message}`);
  }

  try {
    const pageSize = await readPdfPageSize(
      path.join(OUT, `${round}-${vp.name}-card-export.pdf`)
    );
    const isA6 =
      pageSize &&
      Math.abs(pageSize.width - 297.64) < 1 &&
      Math.abs(pageSize.height - 419.53) < 1;
    if (!isA6) {
      issues.push(`${vp.name}: card PDF page is ${JSON.stringify(pageSize)}, expected A6`);
    }
    artifacts[`${vp.name}-card-pdf`] = pageSize
      ? `${pageSize.width.toFixed(2)}x${pageSize.height.toFixed(2)}pt`
      : "unreadable";
  } catch (error) {
    issues.push(`${vp.name}: card PDF validation failed: ${error.message}`);
  }

  if (vp.name === "desktop-1440x900") {
    // Long title and subtitle must wrap or shrink without overflowing the card.
    const longTitle = "MR. ELECTRICAL WORKS AND HARDWARE SUPPLY CO.";
    const longSubtitle =
      "Scan to chat with our team on WhatsApp for orders and support";
    await page.getByLabel("Business or display name").fill(longTitle);
    await page.getByLabel("Subtitle / call to action").fill(longSubtitle);
    await page.waitForTimeout(400);
    const longOverflow = await measureOverflow(page);
    if (longOverflow.overflow) {
      issues.push(
        `desktop-1440x900: long card copy horizontal overflow ${JSON.stringify(longOverflow)}`
      );
    }
    await page.screenshot({
      path: path.join(OUT, `${round}-${vp.name}-06b-long-title.png`),
      fullPage: true,
    });

    try {
      const svgDownload = page.waitForEvent("download", { timeout: 15000 });
      await page.getByRole("button", { name: "Download SVG" }).click();
      const svgTarget = path.join(OUT, `${round}-${vp.name}-long-title.svg`);
      await (await svgDownload).saveAs(svgTarget);
      const longSvg = await readFile(svgTarget, "utf8");
      const tspans = [...longSvg.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map(
        (match) => match[1]
      );
      if (tspans.length < 2) issues.push("desktop-1440x900: long SVG title did not wrap");
      if (tspans.some((line) => line.length > 38)) {
        issues.push("desktop-1440x900: long SVG title line exceeds safe width");
      }
      const subtitleSize = Number(
        longSvg.match(/<text x="400" y="868"[^>]*font-size="([\d.]+)"/)?.[1] ?? "0"
      );
      if (subtitleSize < 12) {
        issues.push(`desktop-1440x900: long SVG subtitle font-size ${subtitleSize} is too small`);
      }
      if (/\b(NaN|undefined)\b/.test(longSvg)) {
        issues.push("desktop-1440x900: long SVG contains NaN or undefined");
      }
    } catch (error) {
      issues.push(`desktop-1440x900: long SVG export failed: ${error.message}`);
    }

    try {
      const pngDownload = page.waitForEvent("download", { timeout: 15000 });
      await page.getByRole("button", { name: "Download Card PNG" }).click();
      const pngTarget = path.join(OUT, `${round}-${vp.name}-long-title.png`);
      await (await pngDownload).saveAs(pngTarget);
      const size = await readPngSize(pngTarget);
      if (size.width !== 1600 || size.height !== 2160) {
        issues.push(
          `desktop-1440x900: long-title PNG is ${size.width}x${size.height}, expected 1600x2160`
        );
      }
    } catch (error) {
      issues.push(`desktop-1440x900: long PNG export failed: ${error.message}`);
    }

    await page.getByLabel("Business or display name").fill("MR. ELECTRICAL WORKS");
    await page.getByLabel("Subtitle / call to action").fill("Scan to chat on WhatsApp");
    await page.waitForTimeout(350);

    // Empty title and subtitle must fall back consistently in the vector export.
    await page.getByLabel("Business or display name").fill("");
    await page.getByLabel("Subtitle / call to action").fill("");
    await page.waitForTimeout(350);
    if (!(await page.getByText("WhatsApp Desk", { exact: true }).count())) {
      issues.push("desktop-1440x900: preview missing WhatsApp Desk fallback title");
    }
    try {
      const fallbackDownload = page.waitForEvent("download", { timeout: 15000 });
      await page.getByRole("button", { name: "Download SVG" }).click();
      const fallbackTarget = path.join(OUT, `${round}-${vp.name}-fallback-title.svg`);
      await (await fallbackDownload).saveAs(fallbackTarget);
      const fallbackSvg = await readFile(fallbackTarget, "utf8");
      if (!fallbackSvg.includes("WhatsApp Desk")) {
        issues.push("desktop-1440x900: SVG missing WhatsApp Desk fallback title");
      }
      if (!fallbackSvg.includes("Scan to chat on WhatsApp")) {
        issues.push("desktop-1440x900: SVG missing default subtitle fallback");
      }
    } catch (error) {
      issues.push(`desktop-1440x900: fallback SVG export failed: ${error.message}`);
    }
    await page.getByLabel("Business or display name").fill("MR. ELECTRICAL WORKS");
    await page.getByLabel("Subtitle / call to action").fill("Scan to chat on WhatsApp");
    await page.waitForTimeout(350);
  }

  // --- State 4: history drawer with saved item ---
  await page.getByRole("button", { name: /Save to History/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /Open saved presets history/ }).click();
  await page.waitForTimeout(400);
  const drawer = page.locator("dialog.wm-drawer");
  if (!(await drawer.isVisible())) issues.push(`${vp.name}: history drawer did not open`);
  if (!(await drawer.getByText("MR. ELECTRICAL WORKS").count())) {
    issues.push(`${vp.name}: saved preset not visible in drawer`);
  }
  if (!(await drawer.locator('[role="img"][aria-label^="QR thumbnail"]').count())) {
    issues.push(`${vp.name}: history QR thumbnail missing`);
  }
  if (!(await drawer.locator('[role="img"][aria-label^="QR thumbnail"] svg').count())) {
    issues.push(`${vp.name}: history QR thumbnail did not render an SVG`);
  }
  const bodyOverflowWhileOpen = await page.evaluate(
    () => document.body.style.overflow === "hidden"
  );
  if (!bodyOverflowWhileOpen) issues.push(`${vp.name}: background scroll not locked with drawer open`);
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-07-history.png`), fullPage: false });
  await drawer.getByRole("button", { name: /Copy link/ }).click();
  await page.waitForTimeout(300);
  if (!(await drawer.getByText("Copied", { exact: true }).count())) {
    issues.push(`${vp.name}: history copy confirmation did not appear`);
  }
  const historyClipboard = await page.evaluate(() => navigator.clipboard.readText());
  if (!historyClipboard.includes("wa.me/919876543210")) {
    issues.push(`${vp.name}: history copy link clipboard mismatch`);
  }

  // Load the saved preset and confirm the studio state is restored.
  await drawer.getByRole("button", { name: /Load preset/ }).click();
  await page.waitForTimeout(350);
  if (await drawer.isVisible()) issues.push(`${vp.name}: drawer did not close after loading preset`);
  const loadedTitle = await page.getByLabel("Business or display name").inputValue();
  if (loadedTitle !== "MR. ELECTRICAL WORKS") {
    issues.push(`${vp.name}: loaded preset title mismatch: ${loadedTitle}`);
  }
  if (!(await page.getByRole("radio", { name: "WhatsApp Icon" }).isChecked())) {
    issues.push(`${vp.name}: loaded preset did not restore WhatsApp badge setting`);
  }
  if (!(await page.getByRole("radio", { name: "Counter Card" }).isChecked())) {
    issues.push(`${vp.name}: loaded preset did not restore counter card mode`);
  }

  // Reopen, delete the preset, and confirm the empty state.
  await page.getByRole("button", { name: /Open saved presets history/ }).click();
  await page.waitForTimeout(300);
  await drawer.getByRole("button", { name: /Delete preset/ }).click();
  await page.waitForTimeout(350);
  if (!(await drawer.getByText("No saved presets yet").count())) {
    issues.push(`${vp.name}: history delete did not produce empty state`);
  }
  await page.screenshot({
    path: path.join(OUT, `${round}-${vp.name}-07b-history-empty.png`),
    fullPage: false,
  });
  await page.getByRole("button", { name: "Close saved presets drawer" }).click();
  await page.waitForTimeout(250);
  if (await drawer.isVisible()) issues.push(`${vp.name}: history drawer did not close`);

  // --- State 5: scrolled view + overflow ---
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  const scrolledOverflow = await measureOverflow(page);
  if (scrolledOverflow.overflow) {
    issues.push(`${vp.name}: scrolled horizontal overflow ${JSON.stringify(scrolledOverflow)}`);
  }
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-08-scrolled.png`), fullPage: false });

  if (vp.name === "desktop-1440x900") {
    // Searchable country combobox and international-number override.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("combobox", { name: /Country dial code/ }).click();
    await page.getByLabel("Search country by name, ISO code, or dial code").fill("United Kingdom");
    await page.waitForTimeout(200);
    await page.getByRole("option", { name: /United Kingdom/ }).click();
    await page.getByLabel("WhatsApp phone number").fill("7911 123456");
    await page.waitForTimeout(500);
    const ukUrl = await page.locator("p[title^='https://wa.me/']").first().getAttribute("title");
    if (!ukUrl || !ukUrl.includes("wa.me/447911123456")) {
      issues.push(`desktop-1440x900: country combobox / international number failed: ${ukUrl}`);
    }
    await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-09-country-search.png`), fullPage: true });

    // Pasting a full international number must sync the country selector too.
    await page.getByLabel("WhatsApp phone number").fill("+1 (415) 555-2671");
    await page.waitForTimeout(500);
    const comboboxLabel = await page.getByRole("combobox").getAttribute("aria-label");
    if (!comboboxLabel?.includes("United States") || !comboboxLabel.includes("+1")) {
      issues.push(`desktop-1440x900: pasted international number did not sync country: ${comboboxLabel}`);
    }
    const usUrl = await page.locator("p[title^='https://wa.me/']").first().getAttribute("title");
    if (!usUrl || !usUrl.includes("wa.me/14155552671")) {
      issues.push(`desktop-1440x900: pasted international number URL incorrect: ${usUrl}`);
    }
    await page.screenshot({
      path: path.join(OUT, `${round}-${vp.name}-09b-international-paste.png`),
      fullPage: true,
    });
  }

  await context.close();
  console.log(`${vp.name} complete`, artifacts[`${vp.name}-raw-png`] ?? "", downloadResults);
}

await browser.close();

const report = { round, base: BASE, consoleErrors, pageErrors, issues, artifacts };
await writeFile(path.join(OUT, `report-round${round}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

if (consoleErrors.length || pageErrors.length || issues.length) {
  process.exitCode = 1;
}
