import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.WAMARK_URL ?? "http://localhost:3001";
const OUT = process.env.WAMARK_QA_OUT ?? path.resolve(`.qa/round${process.env.WAMARK_QA_ROUND ?? 7}`);
const round = Number(process.env.WAMARK_QA_ROUND ?? 7);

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
    return {
      innerWidth: window.innerWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: body.scrollWidth,
      overflow: doc.scrollWidth > window.innerWidth + 0.5,
    };
  });
}

async function readPngSize(filePath) {
  const buffer = await readFile(filePath);
  if (buffer.length < 24) throw new Error("PNG too short");
  const isPngSignature =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (!isPngSignature) throw new Error("File does not have PNG magic bytes");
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

const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch(
  existsSync(macChrome) ? { executablePath: macChrome, headless: true, args: ["--no-sandbox"] } : {}
);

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

  if (!(await page.getByRole("radio", { name: "Shopfront Standee" }).isChecked())) {
    issues.push(`${vp.name}: Shopfront Standee not active by default`);
  }
  if (!(await page.getByRole("radio", { name: "Editorial Sage" }).isChecked())) {
    issues.push(`${vp.name}: Editorial Sage not default theme`);
  }

  const initialOverflow = await measureOverflow(page);
  if (initialOverflow.overflow) {
    issues.push(`${vp.name}: initial overflow ${JSON.stringify(initialOverflow)}`);
  }

  // Verify zero hardcoded names/numbers, clean empty inputs, empty-state prompt, and disabled export buttons
  const initialBodyText = await page.locator("body").innerText();
  if (/MR\.?\s*ELECTRICAL\s*WORKS/i.test(initialBodyText) || /62944\s*12062/.test(initialBodyText)) {
    issues.push(`${vp.name}: hardcoded business name or number present in initial DOM`);
  }
  const initialPhoneVal = await page.getByLabel("WhatsApp phone number").inputValue();
  const initialNameVal = await page.getByLabel("Your Name / Shop Name (optional)").inputValue();
  if (initialPhoneVal !== "" || initialNameVal !== "") {
    issues.push(`${vp.name}: non-empty initial inputs phone="${initialPhoneVal}" name="${initialNameVal}"`);
  }
  const emptyPromptText = await page.getByTestId("qr-empty-state").innerText();
  if (!emptyPromptText.includes("Enter your WhatsApp number to generate your QR")) {
    issues.push(`${vp.name}: missing empty-state prompt on preview stage (${emptyPromptText})`);
  }
  for (const btnName of ["Download PNG", "Download SVG", "Download Print PDF", "Save to History"]) {
    if (!(await page.getByRole("button", { name: btnName }).isDisabled())) {
      issues.push(`${vp.name}: ${btnName} should be disabled while phone input is empty`);
    }
  }
  if (vp.name === "desktop-1440x900") {
    await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-empty.png`), fullPage: true });
  }

  // Step A: Enter only phone number, leave Name blank, verify formatted number displays cleanly
  await page.getByLabel("WhatsApp phone number").fill("91234 56789");
  await page.waitForTimeout(450);

  const phoneOnlySheetText = await page.getByTestId("standee-preview-sheet").innerText();
  if (!phoneOnlySheetText.includes("+91 91234 56789")) {
    issues.push(`${vp.name}: phone-only preview missing +91 91234 56789`);
  }
  if (/Rahul Studio|Cafe Aroma|ELECTRICAL/i.test(phoneOnlySheetText)) {
    issues.push(`${vp.name}: leaked fallback name in blank-name preview: ${phoneOnlySheetText}`);
  }
  if (vp.name === "desktop-1440x900") {
    await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-phone-only.png`), fullPage: true });
  }

  // Step B: Enter custom name directly in Step 1 & verify synchronization
  await page.getByLabel("Headline / greeting").fill("Chat with us on WhatsApp");
  await page.getByLabel("Subtitle").fill("Scan the QR code to message us directly.");
  await page.getByLabel("Your Name / Shop Name (optional)").fill("Kiran Bakery");
  await page.waitForTimeout(450);
  const namedSheetText = await page.getByTestId("standee-preview-sheet").innerText();
  if (!namedSheetText.includes("Kiran Bakery") || !namedSheetText.includes("+91 91234 56789")) {
    issues.push(`${vp.name}: standee preview did not update with Kiran Bakery & +91 91234 56789`);
  }

  // Check A5 live preview proportion (QR box ~48% of standee sheet width)
  const a5Sheet = await page.getByTestId("standee-preview-sheet").boundingBox();
  const a5Qr = await page.getByTestId("standee-preview-sheet").locator('[role="img"]').boundingBox();
  if (!a5Sheet || !a5Qr || Math.abs(a5Sheet.width / a5Sheet.height - 148 / 210) > 0.03) {
    issues.push(`${vp.name}: A5 aspect ratio mismatch: ${JSON.stringify(a5Sheet)}`);
  }

  const popOverflow = await measureOverflow(page);
  if (popOverflow.overflow) {
    issues.push(`${vp.name}: populated overflow ${JSON.stringify(popOverflow)}`);
  }
  const clippedButtons = await page.evaluate(() => {
    const hits = [];
    for (const btn of Array.from(document.querySelectorAll('[role="radio"]'))) {
      if (btn.scrollWidth > btn.clientWidth + 1.5) {
        hits.push(btn.textContent?.trim() || "radio");
      }
    }
    return hits;
  });
  if (clippedButtons.length) {
    issues.push(`${vp.name}: clipped segmented buttons: ${clippedButtons.join(", ")}`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-a5-sage.png`), fullPage: true });

  // Download Counter Standee (A5) PNG (1748x2480)
  let a5PngPath = "";
  try {
    const pngPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.getByRole("button", { name: "Download PNG" }).click();
    const dl = await pngPromise;
    const filename = dl.suggestedFilename();
    if (filename !== "wamark-a5-standee-919123456789.png") {
      issues.push(`${vp.name}: unexpected A5 filename ${filename}`);
    }
    a5PngPath = path.join(OUT, `${round}-${vp.name}-${filename}`);
    await dl.saveAs(a5PngPath);
    const size = await readPngSize(a5PngPath);
    if (size.width !== 1748 || size.height !== 2480) {
      issues.push(`${vp.name}: A5 PNG size ${size.width}x${size.height} != 1748x2480`);
    }
    artifacts[`${vp.name}-a5-png`] = `${size.width}x${size.height}`;
  } catch (err) {
    issues.push(`${vp.name}: A5 PNG failed: ${err.message}`);
  }

  // Switch to Phone Screen Card (9:16) and test download (1080x1920)
  await page.getByRole("radio", { name: /Phone Screen Card/ }).click();
  await page.waitForTimeout(400);

  const phoneSheet = await page.getByTestId("standee-preview-sheet").boundingBox();
  if (!phoneSheet || Math.abs(phoneSheet.width / phoneSheet.height - 9 / 16) > 0.03) {
    issues.push(`${vp.name}: 9:16 aspect ratio mismatch: ${JSON.stringify(phoneSheet)}`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, `${round}-${vp.name}-phone-card.png`), fullPage: true });

  let phonePngPath = "";
  try {
    const pngPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.getByRole("button", { name: "Download PNG" }).click();
    const dl = await pngPromise;
    const filename = dl.suggestedFilename();
    if (filename !== "wamark-phone-card-919123456789.png") {
      issues.push(`${vp.name}: unexpected phone card filename ${filename}`);
    }
    phonePngPath = path.join(OUT, `${round}-${vp.name}-${filename}`);
    await dl.saveAs(phonePngPath);
    const size = await readPngSize(phonePngPath);
    if (size.width !== 1080 || size.height !== 1920) {
      issues.push(`${vp.name}: phone PNG size ${size.width}x${size.height} != 1080x1920`);
    }
    artifacts[`${vp.name}-phone-png`] = `${size.width}x${size.height}`;
  } catch (err) {
    issues.push(`${vp.name}: phone PNG failed: ${err.message}`);
  }

  // Open BOTH downloaded PNGs in Playwright on desktop to visually inspect them!
  if (vp.name === "desktop-1440x900") {
    for (const [label, filePath] of [
      ["downloaded-a5-standee", a5PngPath],
      ["downloaded-phone-card", phonePngPath],
    ]) {
      if (!filePath) continue;
      const inspectPage = await context.newPage();
      const b64 = (await readFile(filePath)).toString("base64");
      await inspectPage.setViewportSize({ width: 900, height: 1400 });
      await inspectPage.setContent(
        `<!doctype html><html><body style="margin:0;background:#E5E7EB;display:flex;justify-content:center;padding:24px;"><img src="data:image/png;base64,${b64}" style="width:100%;max-width:780px;height:auto;box-shadow:0 4px 20px rgba(0,0,0,0.12);" /></body></html>`
      );
      await inspectPage.waitForTimeout(200);
      await inspectPage.screenshot({
        path: path.join(OUT, `${round}-${label}.png`),
        fullPage: true,
      });
      await inspectPage.close();
    }

    // Also verify WhatsApp Signal A5 PDF & Raw QR Only (1024x1024)
    await page.getByRole("radio", { name: /Counter Standee \(A5\)/ }).click();
    await page.getByRole("radio", { name: "WhatsApp Signal" }).click();
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(OUT, `${round}-desktop-a5-signal.png`), fullPage: true });

    const pdfPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.getByRole("button", { name: "Download Print PDF" }).click();
    const pdfDl = await pdfPromise;
    const pdfPath = path.join(OUT, `${round}-${pdfDl.suggestedFilename()}`);
    await pdfDl.saveAs(pdfPath);
    const pdfSize = await readPdfPageSize(pdfPath);
    if (!pdfSize || Math.abs(pdfSize.width - 419.53) > 1.5 || Math.abs(pdfSize.height - 595.28) > 1.5) {
      issues.push(`desktop: A5 PDF mismatch ${JSON.stringify(pdfSize)}`);
    }

    // Switch to Raw QR Only and verify 1024x1024 PNG
    await page.getByRole("radio", { name: "Raw QR Only" }).click();
    await page.waitForTimeout(300);
    const rawPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.getByRole("button", { name: /Download Raw PNG/ }).click();
    const rawDl = await rawPromise;
    const rawPath = path.join(OUT, `${round}-${rawDl.suggestedFilename()}`);
    await rawDl.saveAs(rawPath);
    const rawSize = await readPngSize(rawPath);
    if (rawSize.width !== 1024 || rawSize.height !== 1024) {
      issues.push(`desktop: Raw QR PNG size ${rawSize.width}x${rawSize.height} != 1024x1024`);
    }
    artifacts.rawPng = `${rawSize.width}x${rawSize.height}`;
  }

  await context.close();
}

await browser.close();

const report = { round, base: BASE, consoleErrors, pageErrors, issues, artifacts };
await writeFile(path.join(OUT, `report-round${round}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

if (consoleErrors.length || pageErrors.length || issues.length) {
  process.exitCode = 1;
}
