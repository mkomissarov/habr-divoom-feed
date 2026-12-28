import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HABR_FEED_URL = "https://habr.com/ru/rss/articles/?fl=ru";
const VC_FEED_URL = "https://vc.ru/rss/all";
const FORBES_FEED_URL = "https://www.forbes.ru/newrss.xml";
const FORBES_FALLBACK_URL =
  "https://news.google.com/rss/search?q=site:forbes.ru&hl=ru&gl=RU&ceid=RU:ru";
const PER_SOURCE = 4;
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

function extractItemTitles(xml) {
  const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)];
  const titles = [];
  for (const match of items) {
    const titleMatch = match[0].match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch) continue;
    const title = decodeXml(titleMatch[1]);
    if (title) titles.push(title);
    if (titles.length >= PER_SOURCE) break;
  }
  return titles;
}

async function fetchXml(url, label) {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
    }
  });
  if (!response.ok) {
    throw new Error(`${label} RSS HTTP ${response.status}`);
  }
  const xml = await response.text();
  if (/<html[\s>]/i.test(xml) && !/<rss[\s>]|<feed[\s>]/i.test(xml)) {
    throw new Error(`${label} returned HTML instead of RSS`);
  }
  return xml;
}

async function fetchTitles(url, label) {
  const titles = extractItemTitles(await fetchXml(url, label));
  if (titles.length === 0) {
    throw new Error(`${label} RSS contained no article titles`);
  }
  return titles;
}

async function fetchForbesTitles() {
  try {
    return await fetchTitles(FORBES_FEED_URL, "Forbes.ru");
  } catch (error) {
    console.error(`Forbes.ru RSS unavailable: ${error.message}`);
    const titles = await fetchTitles(FORBES_FALLBACK_URL, "Forbes.ru fallback");
    return titles.map((title) => title.replace(/\s+-\s+Forbes\.ru$/i, "").trim());
  }
}

function interleave(groups) {
  const mixed = [];
  const count = Math.max(...groups.map((group) => group.titles.length));
  for (let i = 0; i < count; i += 1) {
    for (const group of groups) {
      if (group.titles[i]) {
        mixed.push({ source: group.source, title: group.titles[i] });
      }
    }
  }
  return mixed;
}

async function main() {
  const [habrTitles, vcTitles, forbesTitles] = await Promise.all([
    fetchTitles(HABR_FEED_URL, "Habr"),
    fetchTitles(VC_FEED_URL, "vc.ru"),
    fetchForbesTitles()
  ]);
  const mixed = interleave([
    { source: "habr", titles: habrTitles },
    { source: "vc", titles: vcTitles },
    { source: "forbes", titles: forbesTitles }
  ]);

  const payload = {
    AppName: "Хабр · vc.ru · Forbes",
    DispData: mixed.map((item, index) => ({
      AppTitle: `${item.source}-${index + 1}`,
      AppData: item.title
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
    <title>Хабр, vc.ru и Forbes для TimesFrame</title>
  </head>
  <body>
    <h1>Хабр, vc.ru и Forbes для TimesFrame</h1>
    <p>Карточки заголовков: <a href="./n.gif">n.gif</a>.</p>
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
