import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FEED_URL = "https://habr.com/ru/rss/articles/?fl=ru";
const ITEM_COUNT = 4;
const MAX_HEADLINE_CHARS = 84;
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
    if (titles.length >= ITEM_COUNT) break;
  }
  return titles;
}

async function main() {
  const response = await fetch(FEED_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; habr-divoom-feed/1.0)",
      Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
    }
  });
  if (!response.ok) {
    throw new Error(`Habr RSS HTTP ${response.status}`);
  }
  const xml = await response.text();
  const titles = extractItemTitles(xml);
  if (titles.length === 0) {
    throw new Error("Habr RSS contained no article titles");
  }
  while (titles.length < ITEM_COUNT) {
    titles.push("—");
  }

  const payload = {
    AppName: "Хабр",
    DispData: titles.map((title, index) => ({
      AppTitle: String(index + 1),
      AppData: title
    }))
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
    <title>Хабр для TimesFrame</title>
  </head>
  <body>
    <h1>Хабр для TimesFrame</h1>
    <p>Устройство читает <a href="./habr.json">habr.json</a>.</p>
    <pre>${JSON.stringify(payload, null, 2)}</pre>
  </body>
</html>
`,
    "utf8"
  );
  console.log(`Wrote ${titles.length} headlines to public/habr.json`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
