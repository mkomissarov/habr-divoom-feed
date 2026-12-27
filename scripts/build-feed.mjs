import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HABR_FEED_URL = "https://habr.com/ru/rss/articles/?fl=ru";
const VC_FEED_URL = "https://vc.ru/rss/all";
const PER_SOURCE = 4;
const MAX_HEADLINE_CHARS = 140;
const SEPARATOR = "     ◆     ";
const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clipHeadline(title) {
  if (title.length <= MAX_HEADLINE_CHARS) return title;
  return `${title.slice(0, MAX_HEADLINE_CHARS - 1).trimEnd()}…`;
}

function extractItemTitles(xml) {
  const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)];
  const titles = [];
  for (const match of items) {
    const titleMatch = match[0].match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch) continue;
    const title = decodeXml(titleMatch[1]);
    if (title) titles.push(clipHeadline(title));
    if (titles.length >= PER_SOURCE) break;
  }
  return titles;
}

async function fetchTitles(url, label) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; habr-divoom-feed/1.1)",
      Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
    }
  });
  if (!response.ok) {
    throw new Error(`${label} RSS HTTP ${response.status}`);
  }
  const titles = extractItemTitles(await response.text());
  if (titles.length === 0) {
    throw new Error(`${label} RSS contained no article titles`);
  }
  return titles;
}

function interleave(habrTitles, vcTitles) {
  const mixed = [];
  const count = Math.max(habrTitles.length, vcTitles.length);
  for (let i = 0; i < count; i += 1) {
    if (habrTitles[i]) mixed.push({ source: "habr", title: habrTitles[i] });
    if (vcTitles[i]) mixed.push({ source: "vc", title: vcTitles[i] });
  }
  return mixed;
}

async function main() {
  const [habrTitles, vcTitles] = await Promise.all([
    fetchTitles(HABR_FEED_URL, "Habr"),
    fetchTitles(VC_FEED_URL, "vc.ru")
  ]);
  const mixed = interleave(habrTitles, vcTitles);
  const ticker = mixed.map((item) => item.title).join(SEPARATOR);

  const payload = {
    AppName: "Хабр · vc.ru",
    DispData: [
      { AppTitle: "ticker", AppData: ticker },
      ...mixed.map((item, index) => ({
        AppTitle: `${item.source}-${index + 1}`,
        AppData: item.title
      }))
    ]
  };

  await mkdir(OUT_DIR, { recursive: true });
  const json = `${JSON.stringify(payload, null, 2)}\n`;
  await writeFile(path.join(OUT_DIR, "habr.json"), json, "utf8");
  await writeFile(
    path.join(OUT_DIR, "index.html"),
    `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <title>Хабр и vc.ru для TimesFrame</title>
  </head>
  <body>
    <h1>Хабр и vc.ru для TimesFrame</h1>
    <p>Устройство читает <a href="./habr.json">habr.json</a>.</p>
    <pre>${JSON.stringify(payload, null, 2)}</pre>
  </body>
</html>
`,
    "utf8"
  );
  console.log(`Wrote ${mixed.length} mixed headlines to public/habr.json`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
