import assert from "node:assert/strict";
import {
  buildWaLink,
  getCountryOptions,
  MESSAGE_TEMPLATES,
  sanitizePhoneInput,
} from "../src/lib/wa-link.ts";
import {
  computeSafeContrastPair,
  evaluateQrContrast,
  getContrastRatio,
  normalizeHex,
  WCAG_MIN_CONTRAST,
} from "../src/lib/qr-contrast.ts";
import {
  deletePresetFromHistory,
  formatPresetTimestamp,
  loadHistory,
  savePresetToHistory,
} from "../src/lib/history.ts";

let checks = 0;

function check(name, fn) {
  try {
    fn();
    checks += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

globalThis.window = { localStorage: new MemoryStorage() };

check("country options default India first and searchable by ISO/dial code", () => {
  const countries = getCountryOptions();
  assert.ok(countries.length > 200);
  assert.equal(countries[0].iso, "IN");
  const uk = countries.find((country) => country.iso === "GB");
  assert.ok(uk);
  assert.equal(uk.dialCode, "+44");
  assert.match(uk.searchText, /\+44/);
});

check("four message templates are available", () => {
  assert.equal(MESSAGE_TEMPLATES.length, 4);
  assert.deepEqual(
    MESSAGE_TEMPLATES.map((template) => template.id),
    ["order-inquiry", "book-appointment", "customer-support", "quick-hello"]
  );
});

check("phone sanitizer strips spaces, parentheses, hyphens, plus, and leading zeros", () => {
  assert.equal(sanitizePhoneInput("+91 (98765) 43210"), "919876543210");
  assert.equal(sanitizePhoneInput("098-765.43210"), "9876543210");
  assert.equal(sanitizePhoneInput("  "), "");
});

check("valid Indian number builds a canonical E.164 wa.me link", () => {
  const result = buildWaLink({ country: "IN", rawPhone: "98765 43210", message: "" });
  assert.equal(result.isValid, true);
  assert.equal(result.e164, "+919876543210");
  assert.equal(result.digitsOnly, "919876543210");
  assert.equal(result.waUrl, "https://wa.me/919876543210");
  assert.equal(result.errorMessage, null);
});

check("message text is URI-encoded in the wa.me link", () => {
  const result = buildWaLink({
    country: "IN",
    rawPhone: "9876543210",
    message: "Hello & welcome?\nOrder #42",
  });
  assert.equal(
    result.waUrl,
    "https://wa.me/919876543210?text=Hello%20%26%20welcome%3F%0AOrder%20%2342"
  );
});

check("pasted international number overrides selected country", () => {
  const result = buildWaLink({
    country: "IN",
    rawPhone: "+1 (415) 555-2671",
    message: "Hi",
  });
  assert.equal(result.isValid, true);
  assert.equal(result.e164, "+14155552671");
});

check("empty and invalid phone numbers fail without producing a URL", () => {
  const empty = buildWaLink({ country: "IN", rawPhone: "", message: "Hi" });
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.waUrl, null);

  const short = buildWaLink({ country: "IN", rawPhone: "12345", message: "Hi" });
  assert.equal(short.isValid, false);
  assert.equal(short.waUrl, null);
  assert.match(short.errorMessage, /short|valid/i);

  const tooLong = buildWaLink({ country: "IN", rawPhone: "98765432101234", message: "" });
  assert.equal(tooLong.isValid, false);
  assert.equal(tooLong.waUrl, null);
});

check("hex normalization expands shorthand and rejects malformed values", () => {
  assert.equal(normalizeHex("#abc"), "#AABBCC");
  assert.equal(normalizeHex("0f1412"), "#0F1412");
  assert.equal(normalizeHex("#12GG00"), null);
  assert.equal(normalizeHex("#12345"), null);
});

check("WCAG contrasts compute correctly for black and white", () => {
  assert.equal(getContrastRatio("#000000", "#FFFFFF"), 21);
  assert.equal(getContrastRatio("#FFFFFF", "#FFFFFF"), 1);
  assert.ok(Math.abs(getContrastRatio("#777777", "#FFFFFF") - 4.48) < 0.05);
});

check("contrast evaluator classifies scan-safe, low-contrast, and inverted pairs", () => {
  const safe = evaluateQrContrast("#0F1412", "#FFFFFF");
  assert.equal(safe.status, "scan-safe");
  assert.ok(safe.ratio >= WCAG_MIN_CONTRAST);

  const low = evaluateQrContrast("#B4B4B4", "#FFFFFF");
  assert.equal(low.status, "low-contrast");
  assert.ok(low.ratio < WCAG_MIN_CONTRAST);

  const inverted = evaluateQrContrast("#FFFFFF", "#0F1412");
  assert.equal(inverted.status, "inverted");
  assert.equal(inverted.isInverted, true);
});

check("Fix Contrast suggestion restores dark-on-light contrast above 4.5:1", () => {
  const pair = computeSafeContrastPair("#B4B4B4", "#FFFFFF");
  const evaluation = evaluateQrContrast(pair.fg, pair.bg);
  assert.equal(evaluation.status, "scan-safe");
  assert.ok(evaluation.ratio >= WCAG_MIN_CONTRAST);
  assert.ok(evaluation.fgLuminance < evaluation.bgLuminance);
});

const baseConfig = {
  country: "IN",
  rawPhone: "9876543210",
  message: "Hello",
  dotStyle: "square",
  cornerStyle: "square",
  quietZone: 18,
  fgColor: "#0F1412",
  bgColor: "#FFFFFF",
  centerBadge: "none",
  customLogoDataUrl: null,
  outputMode: "raw",
  cardTitle: "MR. ELECTRICAL WORKS",
  cardSubtitle: "Scan to chat on WhatsApp",
  cardShowPhone: true,
};

check("history persists, loads, orders newest first, and deletes presets", () => {
  window.localStorage.clear();
  const first = savePresetToHistory({
    e164: "+919876543210",
    formattedPhone: "+91 98765 43210",
    waUrl: "https://wa.me/919876543210",
    displayName: "MR. ELECTRICAL WORKS",
    eccLevel: "M",
    config: baseConfig,
  });
  assert.equal(first.storageOk, true);
  assert.equal(first.items.length, 1);

  const second = savePresetToHistory({
    e164: "+14155552671",
    formattedPhone: "+1 415 555 2671",
    waUrl: "https://wa.me/14155552671",
    displayName: "Desk Two",
    eccLevel: "H",
    config: { ...baseConfig, centerBadge: "whatsapp" },
  });
  assert.equal(second.items.length, 2);
  assert.equal(second.items[0].displayName, "Desk Two");

  const loaded = loadHistory();
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].e164, "+14155552671");

  const remaining = deletePresetFromHistory(second.saved.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].e164, "+919876543210");
});

check("history rejects malformed localStorage payloads", () => {
  window.localStorage.setItem("wamark:history:v1", "{not json");
  assert.deepEqual(loadHistory(), []);
  window.localStorage.setItem("wamark:history:v1", JSON.stringify([{ id: 2 }]));
  assert.deepEqual(loadHistory(), []);
  window.localStorage.setItem(
    "wamark:history:v1",
    JSON.stringify([
      {
        id: "partial",
        createdAt: new Date().toISOString(),
        e164: "+919876543210",
        formattedPhone: "+91 98765 43210",
        waUrl: "https://wa.me/919876543210",
        displayName: "Partial",
        eccLevel: "M",
        config: { country: "IN", rawPhone: "9876543210" },
      },
    ])
  );
  assert.deepEqual(loadHistory(), []);
});

check("history reports storage failure instead of claiming success", () => {
  const failingWindow = {
    localStorage: {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("quota exceeded");
      },
    },
  };
  const previousWindow = globalThis.window;
  globalThis.window = failingWindow;
  try {
    const result = savePresetToHistory({
      e164: "+919876543210",
      formattedPhone: "+91 98765 43210",
      waUrl: "https://wa.me/919876543210",
      displayName: "Storage Test",
      eccLevel: "M",
      config: baseConfig,
    });
    assert.equal(result.storageOk, false);
  } finally {
    globalThis.window = previousWindow;
  }
});

check("timestamps format without throwing", () => {
  assert.ok(formatPresetTimestamp("2026-12-08T10:42:00.000Z").length > 0);
  assert.equal(formatPresetTimestamp("not-a-date"), "not-a-date");
});

console.log(`\n${checks} library checks passed.`);
