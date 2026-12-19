import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as simpleIcons from "simple-icons";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const CONFIG_PATH = join(__dirname, "config.json");
const DATA_PATH = join(__dirname, "data", "github.json");
const CARDS_DIR = join(__dirname, "cards");
const FONT_REGULAR_PATH = join(
  ROOT,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-400-normal.woff2"
);
const FONT_BOLD_PATH = join(
  ROOT,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-700-normal.woff2"
);

const LOOP_SECONDS = 12;

// Build slug -> icon lookup for simple-icons
const ICONS_BY_SLUG = new Map();
for (const val of Object.values(simpleIcons)) {
  if (val && typeof val === "object" && val.slug && val.path) {
    ICONS_BY_SLUG.set(val.slug, val);
  }
}

// Fallback minimal 24x24 line icons when simple-icons doesn't include a slug
const FALLBACK_LINE_ICONS = {
  linkedin: `<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><line x1="8" y1="10.5" x2="8" y2="16.5"/><circle cx="8" cy="7.5" r="0.9" fill="currentColor" stroke="none"/><path d="M12 16.5v-6m0 2.5a2.5 2.5 0 0 1 4.5-1.5v5"/></g>`,
  mail: `<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 6.2 8.5-6.2"/></g>`,
  code: `<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="14" y1="5" x2="10" y2="19"/></g>`,
};

// 5x7 bitmap pixel font for header name
const PIXEL_FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function escapeXml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function shortHash(text) {
  return createHash("sha1").update(String(text)).digest("hex").slice(0, 7);
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function formatNumber(n) {
  return Number(n).toLocaleString("en-US");
}

function formatShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function formatShortMonthDay(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let i = 0;
  while (i < words.length && lines.length < maxLines) {
    let line = words[i++];
    while (i < words.length && (line + " " + words[i]).length <= maxChars) {
      line += " " + words[i++];
    }
    if (lines.length === maxLines - 1 && i < words.length) {
      const remaining = line + " " + words.slice(i).join(" ");
      line = remaining.length > maxChars ? remaining.slice(0, maxChars - 1).trimEnd() + "…" : remaining;
      lines.push(line);
      break;
    }
    lines.push(line);
  }
  return lines;
}

function renderIcon(slug, x, y, size, color) {
  const si = ICONS_BY_SLUG.get(slug);
  if (si) {
    return `<g transform="translate(${x}, ${y}) scale(${(size / 24).toFixed(4)})" fill="${color}"><path d="${si.path}"/></g>`;
  }
  const fb = FALLBACK_LINE_ICONS[slug] || FALLBACK_LINE_ICONS.code;
  return `<g transform="translate(${x}, ${y}) scale(${(size / 24).toFixed(4)})" color="${color}">${fb}</g>`;
}

// Compute contribution streaks from chronological day array
function computeStreaks(calendar) {
  const sorted = [...calendar].sort((a, b) => a.date.localeCompare(b.date));
  let longest = { length: 0, start: "", end: "", dates: new Set() };
  let curRun = { length: 0, start: "", end: "", dates: [] };

  for (const day of sorted) {
    if (day.count > 0) {
      if (curRun.length === 0) {
        curRun = { length: 1, start: day.date, end: day.date, dates: [day.date] };
      } else {
        curRun.length += 1;
        curRun.end = day.date;
        curRun.dates.push(day.date);
      }
      if (curRun.length > longest.length) {
        longest = {
          length: curRun.length,
          start: curRun.start,
          end: curRun.end,
          dates: new Set(curRun.dates),
        };
      }
    } else {
      curRun = { length: 0, start: "", end: "", dates: [] };
    }
  }

  // Current streak: count backwards from last day (allow today to be 0 if yesterday > 0)
  let current = { length: 0, start: "", end: "" };
  let idx = sorted.length - 1;
  if (idx >= 0 && sorted[idx].count === 0) idx -= 1;
  let endIdx = idx;
  while (idx >= 0 && sorted[idx].count > 0) {
    idx -= 1;
  }
  if (endIdx > idx) {
    current = {
      length: endIdx - idx,
      start: sorted[idx + 1].date,
      end: sorted[endIdx].date,
    };
  }

  return {
    longest,
    current,
    rangeStart: sorted[0]?.date || "",
    rangeEnd: sorted[sorted.length - 1]?.date || "",
  };
}

// Deterministic sample data used only when profile/data/github.json is missing
function generateSampleData() {
  const rand = seededRand(20261220);
  const calendar = [];
  const totalDays = 365;
  const endDate = new Date("2026-12-19T00:00:00Z");

  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(endDate);
    d.setUTCDate(endDate.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const dayIndex = totalDays - 1 - i;

    let count = 0;
    // Create a clear 19-day longest streak around day 220..238 and a 6-day current streak
    if (dayIndex >= 220 && dayIndex <= 238) {
      count = 2 + Math.floor(rand() * 8);
    } else if (dayIndex >= totalDays - 6) {
      count = 1 + Math.floor(rand() * 5);
    } else if (rand() > 0.38) {
      count = 1 + Math.floor(Math.pow(rand(), 1.6) * 10);
    }

    const level =
      count === 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 7 ? 3 : 4;
    calendar.push({ date: iso, count, level });
  }

  const totalContributions = calendar.reduce((acc, d) => acc + d.count, 0);

  return {
    source: "sample",
    followers: 42,
    stats: {
      commits: 684,
      prs: 38,
      issues: 21,
      stars: 57,
      repos: 18,
    },
    totalContributions,
    calendar,
    languages: [
      { name: "TypeScript", size: 42000 },
      { name: "JavaScript", size: 26000 },
      { name: "PHP", size: 17000 },
      { name: "CSS", size: 9000 },
      { name: "HTML", size: 6000 },
    ],
  };
}

// Read avatar with sharp and convert to 40x40 grid of quantized shades (0 = background, 1..7 = accent)
async function buildAvatarGrid(config) {
  const avatarPath = join(ROOT, config.avatar || "Avatar.jpg");
  const size = 40;
  if (!existsSync(avatarPath)) {
    return null;
  }

  const meta = await sharp(avatarPath).metadata();
  const crop = config.avatarCrop || { x: 0.34, y: 0.25, size: 0.4 };
  const side = Math.min(
    Math.round(meta.width * crop.size),
    meta.width,
    meta.height
  );
  const left = Math.max(0, Math.min(meta.width - side, Math.round(meta.width * crop.x)));
  const top = Math.max(0, Math.min(meta.height - side, Math.round(meta.height * crop.y)));

  const { data } = await sharp(avatarPath)
    .extract({ left, top, width: side, height: side })
    .resize(size, size, { fit: "cover", kernel: "lanczos3" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lum = [];
  const bgMask = [];
  for (let i = 0; i < size * size; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Detect plain white / near-white studio background (including light anti-aliased edge halo) or transparency
    const isBg = a < 40 || (r > 215 && g > 215 && b > 215 && Math.max(r, g, b) - Math.min(r, g, b) < 20);
    lum.push(l);
    bgMask.push(isBg);
  }

  // Contrast-stretch non-background pixels across 1..7 so facial features read vividly
  const fgLums = lum.filter((_, idx) => !bgMask[idx]).sort((a, b) => a - b);
  const low = fgLums[Math.floor(fgLums.length * 0.04)] ?? 0;
  const high = fgLums[Math.floor(fgLums.length * 0.96)] ?? 255;
  const span = Math.max(1, high - low);

  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      if (bgMask[idx]) {
        row.push(0);
      } else {
        const norm = Math.max(0, Math.min(1, (lum[idx] - low) / span));
        // Level 1 = lightest skin/highlight, Level 7 = darkest hair/shadow
        const level = Math.min(7, Math.max(1, Math.round((1 - norm) * 6) + 1));
        row.push(level);
      }
    }
    grid.push(row);
  }
  return grid;
}

// Subset JetBrains Mono fonts to only the unique characters used in a given SVG
async function buildFontFaceCss(text, regularBuf, boldBuf) {
  const uniqueChars = [...new Set([...text, " ", "0", "1"])].join("");
  const [subReg, subBold] = await Promise.all([
    subsetFont(regularBuf, uniqueChars, { targetFormat: "woff2" }),
    subsetFont(boldBuf, uniqueChars, { targetFormat: "woff2" }),
  ]);

  const regB64 = Buffer.from(subReg).toString("base64");
  const boldB64 = Buffer.from(subBold).toString("base64");

  return `
@font-face {
  font-family: "JetBrains Mono";
  font-style: normal;
  font-weight: 400;
  src: url("data:font/woff2;base64,${regB64}") format("woff2");
}
@font-face {
  font-family: "JetBrains Mono";
  font-style: normal;
  font-weight: 700;
  src: url("data:font/woff2;base64,${boldB64}") format("woff2");
}`;
}

function wrapSvg({ width, height, title, css, body, fontCss }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
${fontCss}
    * { box-sizing: border-box; }
    text { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }
    @media (prefers-reduced-motion: reduce) {
      .anim, .anim-line, .anim-sweep, .anim-flip, .anim-drop, .anim-fade {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
      .anim-sweep { opacity: 0 !important; }
    }
${css}
  </style>
${body}
</svg>
`;
}

function sampleBadge(isSample, x, y, palette) {
  if (!isSample) return "";
  return `
  <g>
    <rect x="${x}" y="${y}" width="92" height="22" rx="4" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    <text x="${x + 46}" y="${y + 14.5}" font-size="10" font-weight="700" fill="${palette.secondary}" text-anchor="middle">Sample data</text>
  </g>`;
}

// ---------------------------------------------------------------------------
// 1. Header Card (1280 x 420)
// ---------------------------------------------------------------------------
function renderHeader(config, palette, mode, avatarGrid) {
  const W = 1280;
  const H = 420;
  const isDark = mode === "dark";

  // 40x40 face mosaic on the left
  const avSize = 40;
  const cell = 7.2;
  const gap = 1.6;
  const gridPx = avSize * cell + (avSize - 1) * gap; // 350.4
  const avX = 36;
  const avY = Math.round((H - gridPx) / 2);

  const faceRects = [];
  if (avatarGrid) {
    for (let y = 0; y < avSize; y++) {
      for (let x = 0; x < avSize; x++) {
        const level = avatarGrid[y][x];
        let fill = palette.face[0];
        if (level > 0) {
          // Flip shade order between light and dark mode so the face reads cleanly in both
          const shadeIdx = isDark ? 8 - level : level;
          fill = palette.face[Math.min(7, Math.max(1, shadeIdx))];
        }
        const rx = (avX + x * (cell + gap)).toFixed(1);
        const ry = (avY + y * (cell + gap)).toFixed(1);
        const delay = ((x + y) * 0.018).toFixed(2);
        faceRects.push(
          `<rect class="anim pop" x="${rx}" y="${ry}" width="${cell}" height="${cell}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  // Right side: 5x7 pixel font name on a grid of squares
  const rawName = (config.headerName || "YOURNAME").toUpperCase().slice(0, 8);
  const chars = [...rawName];
  const glyphW = 5;
  const glyphH = 7;
  const letterGap = 1;
  const nameCols = chars.length * glyphW + Math.max(0, chars.length - 1) * letterGap;
  const padCols = 2;
  const padRows = 2;
  const cols = nameCols + padCols * 2;
  const rows = glyphH + padRows * 2;

  const rightAreaX = 434;
  const rightAreaW = W - rightAreaX - 42;
  const nGap = 3.2;
  const nCell = Math.min(13.5, Math.floor(((rightAreaW - (cols - 1) * nGap) / cols) * 10) / 10);
  const nGridW = cols * nCell + (cols - 1) * nGap;
  const nGridH = rows * nCell + (rows - 1) * nGap;
  const nStartX = rightAreaX + Math.round((rightAreaW - nGridW) / 2);
  const nStartY = 66;

  // Build bitmap mask for the name
  const isNamePixel = new Set();
  chars.forEach((ch, idx) => {
    const bmp = PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[" "];
    const baseCol = padCols + idx * (glyphW + letterGap);
    for (let r = 0; r < glyphH; r++) {
      for (let c = 0; c < glyphW; c++) {
        if (bmp[r][c] === "1") {
          isNamePixel.add(`${baseCol + c},${padRows + r}`);
        }
      }
    }
  });

  const rand = seededRand(90210 + rawName.length * 17);
  const nameRects = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = (nStartX + c * (nCell + nGap)).toFixed(1);
      const py = (nStartY + r * (nCell + nGap)).toFixed(1);
      const key = `${c},${r}`;
      const randLevel = rand() < 0.42 ? 0 : rand() < 0.72 ? 1 : rand() < 0.9 ? 2 : 3;
      const bgFill = palette.squares[randLevel];
      const fgFill = isDark ? palette.squares[4] : palette.squares[3];
      const delay = (0.35 + (c / Math.max(1, cols - 1)) * 1.15 + r * 0.015).toFixed(2);

      if (isNamePixel.has(key)) {
        // Base random square underneath, lit pixel square animates on top left-to-right
        nameRects.push(
          `<rect x="${px}" y="${py}" width="${nCell}" height="${nCell}" rx="2.5" fill="${bgFill}"/>`,
          `<rect class="anim lit" x="${px}" y="${py}" width="${nCell}" height="${nCell}" rx="2.5" fill="${fgFill}" style="animation-delay:${delay}s"/>`
        );
      } else {
        nameRects.push(
          `<rect x="${px}" y="${py}" width="${nCell}" height="${nCell}" rx="2.5" fill="${palette.squares[rand() < 0.65 ? 0 : 1]}" opacity="${rand() < 0.65 ? "0.7" : "0.45"}"/>`
        );
      }
    }
  }

  // Divider accent bar
  const roleLines = wrapText(config.role || "Developer", 60, 2);
  const roleY = nStartY + nGridH + 54;
  const locY = roleY + roleLines.length * 28 + 20;

  const sweepGradId = `sweep-${mode}`;
  const clipId = `name-clip-${mode}`;

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: avPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes avPop {
      0%, 2% { opacity: 0.12; transform: scale(0.55); }
      7% { opacity: 1; transform: scale(1.06); }
      10%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0.12; transform: scale(0.55); }
    }
    .lit {
      transform-box: fill-box;
      transform-origin: center;
      animation: nameLit ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes nameLit {
      0%, 3% { opacity: 0; transform: scale(0.75); }
      8% { opacity: 1; transform: scale(1.08); }
      11%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.75); }
    }
    .anim-sweep {
      animation: sweep ${LOOP_SECONDS}s ease-in-out infinite;
      opacity: 0;
    }
    @keyframes sweep {
      0%, 22% { transform: translateX(-220px); opacity: 0; }
      26% { opacity: 0.55; }
      46% { transform: translateX(${Math.round(nGridW + 220)}px); opacity: 0.55; }
      50%, 100% { transform: translateX(${Math.round(nGridW + 220)}px); opacity: 0; }
    }
    .anim-fade {
      animation: fadeHold ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes fadeHold {
      0%, 8% { opacity: 0; transform: translateY(6px); }
      14%, 82% { opacity: 1; transform: translateY(0); }
      90%, 100% { opacity: 0; transform: translateY(6px); }
    }
  `;

  const textContent = `${rawName} ${config.role} ${config.location} @${config.username}`;

  const body = `
  <defs>
    <linearGradient id="${sweepGradId}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${palette.card}" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="${isDark ? "0.28" : "0.55"}"/>
      <stop offset="100%" stop-color="${palette.card}" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="${clipId}">
      <rect x="${nStartX}" y="${nStartY}" width="${nGridW}" height="${nGridH}" rx="4"/>
    </clipPath>
  </defs>

  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>

  <!-- Avatar mosaic frame -->
  <rect x="${avX - 8}" y="${avY - 8}" width="${gridPx + 16}" height="${gridPx + 16}" rx="10" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <g>${faceRects.join("")}</g>

  <!-- Subtle vertical separator -->
  <line x1="414" y1="36" x2="414" y2="${H - 36}" stroke="${palette.border}" stroke-width="1"/>

  <!-- Name pixel grid + sweeping highlight -->
  <g>${nameRects.join("")}</g>
  <g clip-path="url(#${clipId})">
    <rect class="anim-sweep" x="${nStartX - 180}" y="${nStartY}" width="160" height="${nGridH}" fill="url(#${sweepGradId})"/>
  </g>

  <!-- Role and location -->
  <g class="anim-fade" style="animation-delay:0.9s">
    ${roleLines
      .map(
        (ln, i) =>
          `<text x="${nStartX}" y="${roleY + i * 28}" font-size="19" font-weight="700" fill="${palette.text}">${escapeXml(ln)}</text>`
      )
      .join("\n    ")}
    <g transform="translate(${nStartX}, ${locY - 13})">
      <rect x="0" y="2" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
      <rect x="4" y="6" width="4" height="4" rx="1" fill="${palette.card}"/>
      <text x="22" y="12.5" font-size="14" fill="${palette.secondary}">${escapeXml(config.location || "")}</text>
      <text x="${Math.round(nGridW)}" y="12.5" font-size="13" fill="${palette.secondary}" text-anchor="end">@${escapeXml(config.username || "")}</text>
    </g>
  </g>
`;

  return {
    name: `header-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: `${rawName} — ${config.role}`, css, body },
  };
}

// ---------------------------------------------------------------------------
// 2. About Card: git log --graph (1280 x 284)
// ---------------------------------------------------------------------------
function renderAbout(config, palette, mode) {
  const W = 1280;
  const entries = (config.about || []).slice(0, 6);
  const rowH = 44;
  const startY = 82;
  const H = Math.max(240, startY + entries.length * rowH + 28);
  const graphX = 48;
  const lineEndY = startY + (entries.length - 1) * rowH;
  const lineLen = Math.max(1, lineEndY - startY);

  const rowsSvg = entries.map((item, i) => {
    const y = startY + i * rowH;
    const hash = shortHash(`${item.message}|${item.date}`);
    const isHead = i === 0;
    const delay = (0.15 + i * 0.24).toFixed(2);
    const refTag = isHead ? ` (HEAD -> main)` : "";
    const msgX = isHead ? 286 : 162;

    return `
  <g class="anim-fade" style="animation-delay:${delay}s">
    <rect x="${graphX - 6}" y="${y - 10}" width="12" height="12" rx="2.5" fill="${isHead ? palette.squares[3] : palette.squares[2]}" stroke="${palette.card}" stroke-width="2"/>
    <text x="74" y="${y + 1}" font-size="14" font-weight="700" fill="${palette.squares[mode === "dark" ? 4 : 3]}">${hash}</text>${
      isHead
        ? `<text x="150" y="${y + 1}" font-size="13" font-weight="700" fill="${palette.squares[mode === "dark" ? 4 : 4]}">${escapeXml(refTag)}</text>`
        : ""
    }
    <text x="${msgX}" y="${y + 1}" font-size="14" fill="${palette.text}">${escapeXml(item.message)}</text>
    <text x="${W - 38}" y="${y + 1}" font-size="13" fill="${palette.secondary}" text-anchor="end">${escapeXml(item.date)}</text>
  </g>`;
  });

  const css = `
    .anim-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawLine ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes drawLine {
      0%, 2% { stroke-dashoffset: ${lineLen}; }
      18%, 82% { stroke-dashoffset: 0; }
      92%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    .anim-fade {
      animation: rowIn ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes rowIn {
      0%, 2% { opacity: 0; transform: translateX(-8px); }
      7%, 82% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(-8px); }
    }
  `;

  const textContent = `ABOUT git log --graph --oneline --decorate (HEAD -> main) ${entries
    .map((e) => `${shortHash(`${e.message}|${e.date}`)} ${e.message} ${e.date}`)
    .join(" ")}`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="34" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
  <text x="56" y="33" font-size="13" font-weight="700" fill="${palette.secondary}">$ git log --graph --oneline --decorate</text>
  <line x1="34" y1="48" x2="${W - 34}" y2="48" stroke="${palette.border}" stroke-width="1"/>

  <line class="anim-line" x1="${graphX}" y1="${startY - 4}" x2="${graphX}" y2="${lineEndY - 4}" stroke="${palette.squares[2]}" stroke-width="2.5" stroke-linecap="round"/>
  ${rowsSvg.join("")}
`;

  return {
    name: `about-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: "About — git log", css, body },
  };
}

// ---------------------------------------------------------------------------
// 3. Stack Card: 8 square tiles per row (1280 wide)
// ---------------------------------------------------------------------------
function renderStack(config, palette, mode) {
  const W = 1280;
  const items = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const padX = 34;
  const gap = 14;
  const tileW = Math.floor((W - padX * 2 - gap * (cols - 1)) / cols);
  const tileH = 112;
  const topY = 66;
  const H = topY + rows * tileH + (rows - 1) * gap + 32;

  const tiles = items.map((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = padX + c * (tileW + gap);
    const y = topY + r * (tileH + gap);
    const delay = (0.08 + idx * 0.085).toFixed(2);
    const iconColor = mode === "dark" ? palette.text : palette.text;
    const iconMarkup = renderIcon(item.icon, Math.round(tileW / 2 - 18), 22, 36, iconColor);

    return `
  <g transform="translate(${x}, ${y})">
    <g class="anim-flip" style="animation-delay:${delay}s">
      <rect x="0" y="0" width="${tileW}" height="${tileH}" rx="8" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
      <rect x="0" y="0" width="${tileW}" height="4" rx="2" fill="${palette.squares[mode === "dark" ? 3 : 2]}"/>
      ${iconMarkup}
      <text x="${Math.round(tileW / 2)}" y="${tileH - 22}" font-size="12.5" font-weight="700" fill="${palette.text}" text-anchor="middle">${escapeXml(item.name)}</text>
    </g>
  </g>`;
  });

  const css = `
    .anim-flip {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes tileFlip {
      0%, 2% { opacity: 0; transform: scaleX(0.05); }
      7% { opacity: 1; transform: scaleX(1.04); }
      10%, 82% { opacity: 1; transform: scaleX(1); }
      91%, 100% { opacity: 0; transform: scaleX(0.05); }
    }
  `;

  const textContent = `STACK ${items.length} tools ${items.map((i) => i.name).join(" ")}`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="34" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
  <text x="56" y="33" font-size="13" font-weight="700" fill="${palette.secondary}">STACK</text>
  <text x="${W - 34}" y="33" font-size="12" fill="${palette.secondary}" text-anchor="end">${items.length} tools</text>
  <line x1="34" y1="48" x2="${W - 34}" y2="48" stroke="${palette.border}" stroke-width="1"/>
  ${tiles.join("")}
`;

  return {
    name: `stack-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: "Tech Stack", css, body },
  };
}

// ---------------------------------------------------------------------------
// 4. Stats Card (half width: 630 x 340) — stacked block towers (log scale)
// ---------------------------------------------------------------------------
function renderStats(data, palette, mode) {
  const W = 630;
  const H = 340;
  const isSample = data.source === "sample";

  const metrics = [
    { label: "Commits", value: data.stats.commits },
    { label: "PRs", value: data.stats.prs },
    { label: "Issues", value: data.stats.issues },
    { label: "Stars", value: data.stats.stars },
    { label: "Repos", value: data.stats.repos },
  ];

  const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(Math.max(0, m.value) + 1)));
  const maxBlocks = 10;
  const blockW = 66;
  const blockH = 14;
  const blockGap = 4;
  const baselineY = 278;
  const startX = 56;
  const colSpacing = 112;

  const towers = metrics.map((m, ci) => {
    const cx = startX + ci * colSpacing;
    const rawRatio = Math.log10(Math.max(0, m.value) + 1) / maxLog;
    const count = m.value > 0 ? Math.max(1, Math.round(rawRatio * maxBlocks)) : 0;

    const blocks = [];
    for (let bi = 0; bi < count; bi++) {
      const y = baselineY - (bi + 1) * blockH - bi * blockGap;
      const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((bi + 1) / maxBlocks) * 4)));
      const delay = (0.12 + ci * 0.14 + bi * 0.055).toFixed(2);
      blocks.push(
        `<rect class="anim-drop" x="${cx}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${palette.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
      );
    }

    // Empty faint ghost slot at bottom if value is 0
    if (count === 0) {
      blocks.push(
        `<rect x="${cx}" y="${baselineY - blockH}" width="${blockW}" height="${blockH}" rx="3" fill="${palette.squares[0]}"/>`
      );
    }

    const numY = baselineY - count * (blockH + blockGap) - 10;
    const numDelay = (0.18 + ci * 0.14 + count * 0.055).toFixed(2);

    return `
  <g>
    ${blocks.join("\n    ")}
    <text class="anim-fade" x="${cx + blockW / 2}" y="${numY}" font-size="16" font-weight="700" fill="${palette.text}" text-anchor="middle" style="animation-delay:${numDelay}s">${formatNumber(m.value)}</text>
    <text x="${cx + blockW / 2}" y="${baselineY + 26}" font-size="12.5" fill="${palette.secondary}" text-anchor="middle">${m.label}</text>
  </g>`;
  });

  const css = `
    .anim-drop {
      animation: dropBlock ${LOOP_SECONDS}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes dropBlock {
      0%, 2% { opacity: 0; transform: translateY(-28px); }
      7%, 82% { opacity: 1; transform: translateY(0); }
      91%, 100% { opacity: 0; transform: translateY(-16px); }
    }
    .anim-fade {
      animation: numFade ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes numFade {
      0%, 3% { opacity: 0; }
      8%, 82% { opacity: 1; }
      91%, 100% { opacity: 0; }
    }
  `;

  const textContent = `STATS log scale ${metrics.map((m) => `${m.label} ${formatNumber(m.value)}`).join(" ")} ${
    isSample ? "Sample data" : ""
  } followers ${formatNumber(data.followers)}`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="28" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
  <text x="50" y="33" font-size="13" font-weight="700" fill="${palette.secondary}">STATS</text>
  ${
    isSample
      ? sampleBadge(true, W - 120, 17, palette)
      : `<text x="${W - 28}" y="33" font-size="12" fill="${palette.secondary}" text-anchor="end">${formatNumber(data.followers)} followers</text>`
  }
  <line x1="28" y1="48" x2="${W - 28}" y2="48" stroke="${palette.border}" stroke-width="1"/>
  <line x1="36" y1="${baselineY + 4}" x2="${W - 36}" y2="${baselineY + 4}" stroke="${palette.border}" stroke-width="1"/>
  ${towers.join("")}
  <text x="28" y="${H - 14}" font-size="10.5" fill="${palette.secondary}">Log scale · ${metrics.length} metrics</text>
`;

  return {
    name: `stats-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: "GitHub Stats", css, body },
  };
}

// ---------------------------------------------------------------------------
// 5. Languages Card (half width: 630 x 340) — 10x10 square waffle grid (1% each)
// ---------------------------------------------------------------------------
function renderLanguages(data, palette, mode) {
  const W = 630;
  const H = 340;
  const isSample = data.source === "sample";

  const rawLangs = (data.languages || []).filter((l) => l.size > 0);
  const totalSize = rawLangs.reduce((a, b) => a + b.size, 0) || 1;
  const top = rawLangs.slice(0, 5);
  const otherSize = rawLangs.slice(5).reduce((a, b) => a + b.size, 0);
  const items = otherSize > 0 ? [...top, { name: "Other", size: otherSize }] : top;

  // Largest-remainder rounding so percentages sum to exactly 100
  const exact = items.map((l) => ({ ...l, pctExact: (l.size / totalSize) * 100 }));
  let pcts = exact.map((l) => Math.floor(l.pctExact));
  let rem = 100 - pcts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((l, i) => ({ i, frac: l.pctExact - Math.floor(l.pctExact) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem; k++) {
    pcts[order[k % order.length].i] += 1;
  }

  // Accent palette ordered strongest to softest (reads from config.json colors)
  const langColors =
    palette.languages ||
    (mode === "dark"
      ? [palette.squares[4], palette.squares[3], palette.squares[2], palette.squares[1], palette.squares[0], palette.border]
      : [palette.squares[4], palette.squares[3], palette.squares[2], palette.squares[1], palette.squares[0], palette.border]);

  const flatSquares = [];
  items.forEach((l, idx) => {
    for (let k = 0; k < pcts[idx]; k++) {
      flatSquares.push(langColors[idx % langColors.length]);
    }
  });
  while (flatSquares.length < 100) flatSquares.push(palette.squares[0]);

  const gCols = 10;
  const cell = 20;
  const gap = 4;
  const startX = 34;
  const startY = 74;

  const rects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / gCols);
    const c = i % gCols;
    const x = startX + c * (cell + gap);
    const y = startY + r * (cell + gap);
    const delay = (0.06 + i * 0.015).toFixed(2);
    rects.push(
      `<rect class="anim pop" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${flatSquares[i]}" style="animation-delay:${delay}s"/>`
    );
  }

  const legX = 310;
  const legStartY = 92;
  const legStep = 34;
  const legend = items.map((l, idx) => {
    const y = legStartY + idx * legStep;
    const delay = (0.25 + idx * 0.14).toFixed(2);
    return `
  <g class="anim-fade" style="animation-delay:${delay}s">
    <rect x="${legX}" y="${y - 12}" width="14" height="14" rx="3" fill="${langColors[idx % langColors.length]}"/>
    <text x="${legX + 26}" y="${y}" font-size="14" font-weight="700" fill="${palette.text}">${escapeXml(l.name)}</text>
    <text x="${W - 34}" y="${y}" font-size="14" fill="${palette.secondary}" text-anchor="end">${pcts[idx]}%</text>
  </g>`;
  });

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes sqPop {
      0%, 2% { opacity: 0.12; transform: scale(0.45); }
      6% { opacity: 1; transform: scale(1.08); }
      9%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0.12; transform: scale(0.45); }
    }
    .anim-fade {
      animation: legIn ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes legIn {
      0%, 3% { opacity: 0; transform: translateX(8px); }
      8%, 82% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(8px); }
    }
  `;

  const textContent = `LANGUAGES 1 square = 1% ${items
    .map((l, i) => `${l.name} ${pcts[i]}%`)
    .join(" ")} ${isSample ? "Sample data" : ""}`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="28" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
  <text x="50" y="33" font-size="13" font-weight="700" fill="${palette.secondary}">LANGUAGES</text>
  ${
    isSample
      ? sampleBadge(true, W - 120, 17, palette)
      : `<text x="${W - 28}" y="33" font-size="12" fill="${palette.secondary}" text-anchor="end">1 square = 1%</text>`
  }
  <line x1="28" y1="48" x2="${W - 28}" y2="48" stroke="${palette.border}" stroke-width="1"/>
  ${rects.join("")}
  ${legend.join("")}
  <text x="${startX}" y="${H - 14}" font-size="10.5" fill="${palette.secondary}">10×10 grid · each square = 1%</text>
`;

  return {
    name: `languages-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: "Languages", css, body },
  };
}

// ---------------------------------------------------------------------------
// 6. Streak Card (1280 x 296) — full year graph + highlighted longest streak
// ---------------------------------------------------------------------------
function renderStreak(data, palette, mode) {
  const W = 1280;
  const H = 296;
  const isSample = data.source === "sample";
  const calendar = data.calendar || [];
  const streaks = computeStreaks(calendar);

  // Align graph to weeks starting on Sunday
  const firstDate = calendar[0]?.date ? new Date(calendar[0].date + "T00:00:00Z") : new Date();
  const leadPad = firstDate.getUTCDay();
  const cells = [];
  for (let i = 0; i < leadPad; i++) cells.push(null);
  for (const d of calendar) cells.push(d);

  const cell = 13.5;
  const gap = 3.2;
  const gridX = 34;
  const gridY = 82;

  const totalWeeks = Math.ceil(cells.length / 7);
  const longestOrder = new Map();
  let lIdx = 0;
  for (const d of calendar) {
    if (streaks.longest.dates.has(d.date)) {
      longestOrder.set(d.date, lIdx++);
    }
  }

  const rects = [];
  for (let i = 0; i < cells.length; i++) {
    const day = cells[i];
    if (!day) continue;
    const w = Math.floor(i / 7);
    const r = i % 7;
    const x = (gridX + w * (cell + gap)).toFixed(1);
    const y = (gridY + r * (cell + gap)).toFixed(1);
    const baseFill = palette.squares[day.level] || palette.squares[0];
    const popDelay = (0.04 + (w / Math.max(1, totalWeeks)) * 0.95).toFixed(2);
    const isLongest = streaks.longest.dates.has(day.date);

    if (isLongest) {
      const sDelay = (1.35 + (longestOrder.get(day.date) || 0) * 0.055).toFixed(2);
      const glowFill = mode === "dark" ? palette.squares[4] : palette.squares[3];
      rects.push(
        `<rect class="anim pop" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${baseFill}" style="animation-delay:${popDelay}s"/>`,
        `<rect class="anim streak-lit" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${glowFill}" stroke="${palette.text}" stroke-width="1" style="animation-delay:${sDelay}s"/>`
      );
    } else {
      rects.push(
        `<rect class="anim pop" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${baseFill}" style="animation-delay:${popDelay}s"/>`
      );
    }
  }

  // Month labels above the graph
  const monthLabels = [];
  let lastMonth = -1;
  for (let w = 0; w < totalWeeks; w++) {
    const firstValid = cells.slice(w * 7, w * 7 + 7).find(Boolean);
    if (!firstValid) continue;
    const d = new Date(firstValid.date + "T00:00:00Z");
    const m = d.getUTCMonth();
    if (m !== lastMonth) {
      lastMonth = m;
      const lbl = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
      monthLabels.push(
        `<text x="${(gridX + w * (cell + gap)).toFixed(1)}" y="${gridY - 10}" font-size="11" fill="${palette.secondary}">${lbl}</text>`
      );
    }
  }

  // Legend below graph
  const legY = gridY + 7 * (cell + gap) + 26;
  const legendSquares = palette.squares
    .map(
      (col, i) =>
        `<rect x="${gridX + 42 + i * 16}" y="${legY - 10}" width="12" height="12" rx="2.5" fill="${col}"/>`
    )
    .join("");

  // Right stats panel
  const panelX = 956;
  const panelW = W - panelX - 34;

  const totalRange =
    streaks.rangeStart && streaks.rangeEnd
      ? `${formatShortMonthDay(streaks.rangeStart)} – ${formatShortDate(streaks.rangeEnd)}`
      : "";
  const curRange =
    streaks.current.length > 0
      ? `${formatShortMonthDay(streaks.current.start)} – ${formatShortMonthDay(streaks.current.end)}`
      : "No active streak";
  const longRange =
    streaks.longest.length > 0
      ? `${formatShortMonthDay(streaks.longest.start)} – ${formatShortDate(streaks.longest.end)}`
      : "None";

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: gPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes gPop {
      0%, 2% { opacity: 0.15; transform: scale(0.5); }
      7%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0.15; transform: scale(0.5); }
    }
    .streak-lit {
      transform-box: fill-box;
      transform-origin: center;
      animation: sLit ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes sLit {
      0%, 5% { opacity: 0; transform: scale(0.6); }
      9% { opacity: 1; transform: scale(1.16); }
      13%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.6); }
    }
    .anim-fade {
      animation: panelFade ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes panelFade {
      0%, 4% { opacity: 0; transform: translateY(6px); }
      10%, 82% { opacity: 1; transform: translateY(0); }
      91%, 100% { opacity: 0; transform: translateY(6px); }
    }
  `;

  const textContent = `CONTRIBUTION STREAK Less More Total Contributions ${formatNumber(
    data.totalContributions
  )} ${totalRange} Current Streak ${streaks.current.length} days ${curRange} Longest Streak ${
    streaks.longest.length
  } days ${longRange} Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec ${
    isSample ? "Sample data" : ""
  }`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="34" y="22" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
  <text x="56" y="33" font-size="13" font-weight="700" fill="${palette.secondary}">CONTRIBUTION STREAK</text>
  ${isSample ? sampleBadge(true, W - 126, 17, palette) : ""}
  <line x1="34" y1="48" x2="${W - 34}" y2="48" stroke="${palette.border}" stroke-width="1"/>

  ${monthLabels.join("")}
  <g>${rects.join("")}</g>

  <text x="${gridX}" y="${legY}" font-size="11" fill="${palette.secondary}">Less</text>
  ${legendSquares}
  <text x="${gridX + 42 + 5 * 16 + 4}" y="${legY}" font-size="11" fill="${palette.secondary}">More</text>
  <rect x="${gridX + 204}" y="${legY - 10}" width="12" height="12" rx="2.5" fill="${palette.squares[mode === "dark" ? 4 : 3]}" stroke="${palette.text}" stroke-width="1"/>
  <text x="${gridX + 224}" y="${legY}" font-size="11" fill="${palette.secondary}">Longest streak</text>

  <line x1="934" y1="68" x2="934" y2="${H - 28}" stroke="${palette.border}" stroke-width="1"/>

  <g class="anim-fade" style="animation-delay:0.4s">
    <text x="${panelX}" y="94" font-size="12" fill="${palette.secondary}">Total contributions</text>
    <text x="${panelX}" y="122" font-size="24" font-weight="700" fill="${palette.text}">${formatNumber(data.totalContributions)}</text>
    <text x="${panelX}" y="139" font-size="11" fill="${palette.secondary}">${escapeXml(totalRange)}</text>

    <line x1="${panelX}" y1="154" x2="${panelX + panelW}" y2="154" stroke="${palette.border}" stroke-width="1"/>

    <text x="${panelX}" y="178" font-size="12" fill="${palette.secondary}">Current streak</text>
    <text x="${panelX}" y="204" font-size="20" font-weight="700" fill="${palette.squares[mode === "dark" ? 4 : 3]}">${streaks.current.length} days</text>
    <text x="${panelX}" y="220" font-size="11" fill="${palette.secondary}">${escapeXml(curRange)}</text>

    <line x1="${panelX}" y1="234" x2="${panelX + panelW}" y2="234" stroke="${palette.border}" stroke-width="1"/>

    <text x="${panelX}" y="254" font-size="12" fill="${palette.secondary}">Longest streak</text>
    <text x="${panelX}" y="276" font-size="18" font-weight="700" fill="${palette.text}">${streaks.longest.length} days · <tspan font-size="11" font-weight="400" fill="${palette.secondary}">${escapeXml(longRange)}</tspan></text>
  </g>
`;

  return {
    name: `streak-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: "Contribution Streak", css, body },
  };
}

// ---------------------------------------------------------------------------
// 7. Projects: heading card + 4 half-width cards
// ---------------------------------------------------------------------------
function renderProjectsHeading(config, palette, mode) {
  const W = 1280;
  const H = 68;
  const count = (config.projects || []).length;

  const squares = Array.from({ length: 8 }, (_, i) => {
    const shade = palette.squares[Math.min(4, Math.floor((i / 8) * 5))];
    const delay = (0.05 + i * 0.08).toFixed(2);
    return `<rect class="anim pop" x="${W - 34 - (8 - i) * 16}" y="28" width="12" height="12" rx="2.5" fill="${shade}" style="animation-delay:${delay}s"/>`;
  }).join("");

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: hPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes hPop {
      0%, 2% { opacity: 0.15; transform: scale(0.5); }
      7%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0.15; transform: scale(0.5); }
    }
  `;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="34" y="28" width="12" height="12" rx="2.5" fill="${palette.squares[3]}"/>
  <text x="56" y="39" font-size="14" font-weight="700" fill="${palette.text}">PROJECTS</text>
  <text x="148" y="39" font-size="12.5" fill="${palette.secondary}">${count} selected repositories</text>
  ${squares}
`;

  return {
    name: `projects-heading-${mode}.svg`,
    textContent: `PROJECTS ${count} selected repositories`,
    svgOptions: { width: W, height: H, title: "Projects", css, body },
  };
}

function renderProjectCard(project, index, palette, mode) {
  const W = 630;
  const H = 196;
  const descLines = wrapText(project.description || "", 58, 2);
  const tags = (project.tags || []).slice(0, 3);
  const delayBase = (0.1 + index * 0.18).toFixed(2);

  // Subtle square accent bar at top
  const barCount = 12;
  const barSquares = Array.from({ length: barCount }, (_, i) => {
    const shade = palette.squares[Math.min(4, Math.max(1, 4 - Math.floor((i / barCount) * 3)))];
    const delay = (0.06 + index * 0.12 + i * 0.045).toFixed(2);
    return `<rect class="anim pop" x="${28 + i * 16}" y="22" width="10" height="10" rx="2" fill="${shade}" style="animation-delay:${delay}s"/>`;
  }).join("");

  // Tags rendered with estimated width for JetBrains Mono (~7.5px/char at 11.5px)
  let tagX = W - 28;
  const tagEls = [...tags].reverse().map((tag) => {
    const w = Math.max(48, Math.round(tag.length * 7.6 + 20));
    tagX -= w;
    const el = `<rect x="${tagX}" y="${H - 44}" width="${w}" height="24" rx="5" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>
    <text x="${tagX + w / 2}" y="${H - 28}" font-size="11.5" fill="${palette.secondary}" text-anchor="middle">${escapeXml(tag)}</text>`;
    tagX -= 8;
    return el;
  });

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: pPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes pPop {
      0%, 2% { opacity: 0.1; transform: scale(0.4); }
      7%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0.1; transform: scale(0.4); }
    }
    .anim-fade {
      animation: pFade ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes pFade {
      0%, 3% { opacity: 0; transform: translateY(5px); }
      9%, 82% { opacity: 1; transform: translateY(0); }
      91%, 100% { opacity: 0; transform: translateY(5px); }
    }
  `;

  const textContent = `${project.name} ${project.description} ${project.language} ${tags.join(" ")} ↗`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  ${barSquares}
  <text x="${W - 28}" y="31" font-size="14" font-weight="700" fill="${palette.secondary}" text-anchor="end">↗</text>

  <g class="anim-fade" style="animation-delay:${delayBase}s">
    <text x="28" y="68" font-size="20" font-weight="700" fill="${palette.text}">${escapeXml(project.name)}</text>
    ${descLines
      .map(
        (ln, i) =>
          `<text x="28" y="${98 + i * 23}" font-size="13.5" fill="${palette.secondary}">${escapeXml(ln)}</text>`
      )
      .join("\n    ")}

    <line x1="28" y1="${H - 58}" x2="${W - 28}" y2="${H - 58}" stroke="${palette.border}" stroke-width="1"/>

    <rect x="28" y="${H - 38}" width="12" height="12" rx="3" fill="${palette.squares[mode === "dark" ? 4 : 3]}"/>
    <text x="48" y="${H - 27}" font-size="13" font-weight="700" fill="${palette.text}">${escapeXml(project.language)}</text>

    ${tagEls.join("\n    ")}
  </g>
`;

  return {
    name: `project-${index + 1}-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: project.name, css, body },
  };
}

// ---------------------------------------------------------------------------
// 8. Link Button Card (296 x 84)
// ---------------------------------------------------------------------------
function renderLinkCard(link, index, palette, mode) {
  const W = 296;
  const H = 84;
  const delay = (0.08 + index * 0.14).toFixed(2);
  const accent = palette.squares[mode === "dark" ? 4 : 3];
  const iconMarkup = renderIcon(link.icon, 26, 27, 30, accent);

  const cornerSquares = [
    [W - 26, 14, 1],
    [W - 40, 14, 2],
    [W - 26, 28, 3],
  ]
    .map(
      ([cx, cy, shade], i) =>
        `<rect class="anim pop" x="${cx}" y="${cy}" width="9" height="9" rx="2" fill="${palette.squares[shade]}" style="animation-delay:${(0.1 + index * 0.12 + i * 0.08).toFixed(2)}s"/>`
    )
    .join("");

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: lPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes lPop {
      0%, 2% { opacity: 0.15; transform: scale(0.45); }
      8%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0.15; transform: scale(0.45); }
    }
    .anim-fade {
      animation: lFade ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes lFade {
      0%, 3% { opacity: 0; transform: translateX(-6px); }
      9%, 82% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(-6px); }
    }
  `;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  ${cornerSquares}
  <g class="anim-fade" style="animation-delay:${delay}s">
    ${iconMarkup}
    <text x="72" y="48" font-size="18" font-weight="700" fill="${palette.text}">${escapeXml(link.label)}</text>
  </g>
`;

  return {
    name: `link-${index + 1}-${mode}.svg`,
    textContent: link.label,
    svgOptions: { width: W, height: H, title: link.label, css, body },
  };
}

// ---------------------------------------------------------------------------
// 9. Footer Card (1280 x 92)
// ---------------------------------------------------------------------------
function renderFooter(palette, mode) {
  const W = 1280;
  const H = 92;
  const totalSquares = 32;
  const barX = 286;
  const sqSize = 13;
  const sqGap = 4;

  const barRects = Array.from({ length: totalSquares }, (_, i) => {
    const shadeIdx = i < 8 ? 1 : i < 18 ? 2 : i < 28 ? 3 : 4;
    const delay = (0.15 + i * 0.045).toFixed(2);
    const x = barX + i * (sqSize + sqGap);
    return `<rect x="${x}" y="40" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${palette.squares[0]}"/>
    <rect class="anim pop" x="${x}" y="40" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${palette.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`;
  }).join("\n    ");

  const doneDelay = (0.15 + totalSquares * 0.045 + 0.1).toFixed(2);

  const css = `
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: fPop ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes fPop {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      6%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.4); }
    }
    .anim-fade {
      animation: fDone ${LOOP_SECONDS}s ease-in-out infinite;
    }
    @keyframes fDone {
      0%, 3% { opacity: 0; transform: translateX(6px); }
      8%, 82% { opacity: 1; transform: translateX(0); }
      91%, 100% { opacity: 0; transform: translateX(6px); }
    }
  `;

  const textContent = `$ git push origin main Everything up-to-date`;

  const body = `
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <text x="34" y="51" font-size="15" font-weight="700" fill="${palette.secondary}">$ <tspan fill="${palette.text}">git push origin main</tspan></text>
  ${barRects}
  <text class="anim-fade" x="${W - 34}" y="51" font-size="14" font-weight="700" fill="${palette.squares[mode === "dark" ? 4 : 3]}" text-anchor="end" style="animation-delay:${doneDelay}s">Everything up-to-date</text>
`;

  return {
    name: `footer-${mode}.svg`,
    textContent,
    svgOptions: { width: W, height: H, title: "Footer — git push origin main", css, body },
  };
}

function buildPicture(baseName, alt, width) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg" />
  <img alt="${escapeXml(alt)}" src="profile/cards/${baseName}-light.svg" width="${width}" />
</picture>`;
}

function buildReadme(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2).map((p, j) => {
      const idx = i + j + 1;
      return `<a href="${escapeXml(p.url)}">${buildPicture(`project-${idx}`, `${p.name} — ${p.description}`, "49%")}</a>`;
    });
    projectRows.push(`<p align="center">\n${pair.join("\n&nbsp;\n")}\n</p>`);
  }

  const linkRow = links
    .map((l, idx) => `<a href="${escapeXml(l.url)}">${buildPicture(`link-${idx + 1}`, l.label, "23%")}</a>`)
    .join("\n&nbsp;\n");

  return `<div align="center">

${buildPicture("header", `${config.headerName} — ${config.role}`, "100%")}

<br />

${buildPicture("about", "About me as a git log graph", "100%")}

<br />

${buildPicture("stack", "Tech stack", "100%")}

<br />

<p align="center">
${buildPicture("stats", "GitHub stats", "49%")}
&nbsp;
${buildPicture("languages", "Programming languages breakdown", "49%")}
</p>

${buildPicture("streak", "Contribution streak calendar", "100%")}

<br />

${buildPicture("projects-heading", "Selected projects", "100%")}

${projectRows.join("\n\n")}

<p align="center">
${linkRow}
</p>

${buildPicture("footer", "git push origin main — Everything up-to-date", "100%")}

</div>
`;
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  const [regularBuf, boldBuf] = await Promise.all([
    readFile(FONT_REGULAR_PATH),
    readFile(FONT_BOLD_PATH),
  ]);

  let data;
  if (existsSync(DATA_PATH)) {
    data = JSON.parse(await readFile(DATA_PATH, "utf8"));
    console.log(`Using fetched GitHub data from profile/data/github.json (${data.username}).`);
  } else {
    data = generateSampleData();
    console.log("No profile/data/github.json found — using sample data (labeled on cards).");
  }

  const avatarGrid = await buildAvatarGrid(config);
  if (!avatarGrid) {
    console.log(`Warning: Avatar file "${config.avatar}" not found. Header mosaic will be empty.`);
  }

  await mkdir(CARDS_DIR, { recursive: true });

  const jobs = [];
  for (const mode of ["light", "dark"]) {
    const palette = config.colors[mode];
    jobs.push(renderHeader(config, palette, mode, avatarGrid));
    jobs.push(renderAbout(config, palette, mode));
    jobs.push(renderStack(config, palette, mode));
    jobs.push(renderStats(data, palette, mode));
    jobs.push(renderLanguages(data, palette, mode));
    jobs.push(renderStreak(data, palette, mode));
    jobs.push(renderProjectsHeading(config, palette, mode));
    (config.projects || []).slice(0, 4).forEach((p, idx) => {
      jobs.push(renderProjectCard(p, idx, palette, mode));
    });
    (config.links || []).slice(0, 4).forEach((l, idx) => {
      jobs.push(renderLinkCard(l, idx, palette, mode));
    });
    jobs.push(renderFooter(palette, mode));
  }

  let totalBytes = 0;
  for (const job of jobs) {
    const fontCss = await buildFontFaceCss(job.textContent, regularBuf, boldBuf);
    const svg = wrapSvg({ ...job.svgOptions, fontCss });
    const outPath = join(CARDS_DIR, job.name);
    await writeFile(outPath, svg, "utf8");
    totalBytes += Buffer.byteLength(svg, "utf8");
  }

  const readme = buildReadme(config);
  await writeFile(join(ROOT, "README.md"), readme, "utf8");

  console.log(
    `Rendered ${jobs.length} SVG cards (${(totalBytes / 1024).toFixed(1)} KB total) into profile/cards/ and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
