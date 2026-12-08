import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("src");
const failures = [];
let checks = 0;

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await collectFiles(fullPath)));
    else if (/\.(ts|tsx|css)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

function fail(message) {
  failures.push(message);
}

function pass(label) {
  checks += 1;
  console.log(`PASS ${label}`);
}

const files = await collectFiles(root);
const sourceEntries = await Promise.all(
  files.map(async (file) => ({ file, content: await readFile(file, "utf8") }))
);
const allSource = sourceEntries.map((entry) => entry.content).join("\n");
const relative = (file) => path.relative(process.cwd(), file);

check("no emoji characters in source", () => {
  for (const { file, content } of sourceEntries) {
    const match = content.match(/\p{Extended_Pictographic}/u);
    if (match) fail(`${relative(file)} contains emoji "${match[0]}"`);
  }
});

check("no debug logging or unresolved markers", () => {
  for (const { file, content } of sourceEntries) {
    if (/console\.(log|warn|debug)\(/.test(content)) fail(`${relative(file)} has console logging`);
    if (/\b(TODO|FIXME|XXX)\b/.test(content)) fail(`${relative(file)} has unresolved markers`);
  }
});

check("no slop motion patterns", () => {
  for (const { file, content } of sourceEntries) {
    if (content.includes("transition-all")) fail(`${relative(file)} uses transition-all`);
    if (/\banimate-(pulse|ping|bounce|spin)\b/.test(content)) {
      fail(`${relative(file)} uses looping motion`);
    }
  }
});

check("no purple, violet, pink, or glow styling", () => {
  for (const { file, content } of sourceEntries) {
    if (/(purple|violet|fuchsia|indigo|pink)/i.test(content)) {
      fail(`${relative(file)} contains off-palette hue keywords`);
    }
    if (/\b(glow|backdrop-blur|blur-)\b/i.test(content)) {
      fail(`${relative(file)} contains glow or blur styling`);
    }
  }
});

check("lucide icon strokes are uniformly 1.5", () => {
  for (const { file, content } of sourceEntries) {
    const matches = [...content.matchAll(/strokeWidth=\{([\d.]+)\}/g)];
    for (const match of matches) {
      if (Number(match[1]) !== 1.5) fail(`${relative(file)} uses strokeWidth ${match[1]}`);
    }
  }
});

check("locked Hallmark tokens exist", () => {
  const tokenNames = [
    "--bg-canvas",
    "--bg-surface",
    "--bg-elevated",
    "--border-hairline",
    "--text-primary",
    "--text-secondary",
    "--accent-wa",
    "--danger",
    "--warning",
  ];
  for (const token of tokenNames) {
    if (!allSource.includes(`${token}:`)) fail(`missing design token ${token}`);
  }
});

check("prefers-reduced-motion is honored", () => {
  const globals = sourceEntries.find((entry) => entry.file.endsWith("globals.css"));
  if (!globals || !globals.content.includes("prefers-reduced-motion: reduce")) {
    fail("globals.css is missing prefers-reduced-motion handling");
  }
  if (!globals || !globals.content.includes("animation-duration: 0.01ms")) {
    fail("reduced-motion rule does not neutralize animations");
  }
});

check("no generic marketing filler or testimonials", () => {
  const banned = [
    "trusted by",
    "loved by",
    "testimonial",
    "lorem ipsum",
    "supercharge",
    "game-changing",
    "revolutionary",
    "seamless",
  ];
  const lower = allSource.toLowerCase();
  for (const phrase of banned) {
    if (lower.includes(phrase)) fail(`source contains generic filler phrase "${phrase}"`);
  }
});

check("no unrequested feature card grids or social proof blocks", () => {
  if (/FeatureCard|Testimonial|LogoCloud|PricingCard/.test(allSource)) {
    fail("source contains an unrequested marketing component");
  }
});

function check(label, fn) {
  const before = failures.length;
  fn();
  if (failures.length > before) {
    console.error(`FAIL ${label}`);
    return;
  }
  pass(label);
}

if (failures.length) {
  console.error("\nSlop audit failures:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`\n${checks} slop checks passed.`);
}
