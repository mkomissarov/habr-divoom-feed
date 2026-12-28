import { readFileSync } from "node:fs";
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
const WEATHER_LAT = process.env.WEATHER_LAT || "59.93863";
const WEATHER_LON = process.env.WEATHER_LON || "30.31413";
const WEEKDAYS_RU = [
  "Воскресенье",
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота"
];
const WEATHER_RU = {
  0: "Ясно",
  1: "Малооблачно",
  2: "Облачно",
  3: "Пасмурно",
  45: "Туман",
  48: "Изморозь",
  51: "Морось",
  53: "Морось",
  55: "Морось",
  56: "Ледяная морось",
  57: "Ледяная морось",
  61: "Дождь",
  63: "Дождь",
  65: "Сильный дождь",
  66: "Ледяной дождь",
  67: "Ледяной дождь",
  71: "Снег",
  73: "Снег",
  75: "Сильный снег",
  77: "Снежные зёрна",
  80: "Ливень",
  81: "Ливень",
  82: "Сильный ливень",
  85: "Снегопад",
  86: "Сильный снегопад",
  95: "Гроза",
  96: "Гроза с градом",
  99: "Гроза с градом"
};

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchXml(url, label, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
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
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await sleep(1500 * attempt);
      }
    }
  }
  throw lastError;
}

async function fetchTitles(url, label) {
  const titles = extractItemTitles(await fetchXml(url, label));
  if (titles.length === 0) {
    throw new Error(`${label} RSS contained no article titles`);
  }
  return titles;
}

function previousTitles(source) {
  try {
    const payload = JSON.parse(readFileSync(path.join(OUT_DIR, "habr.json"), "utf8"));
    return (payload.DispData || [])
      .filter((row) => String(row.AppTitle || "").startsWith(`${source}-`))
      .map((row) => String(row.AppData || "").trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchTitlesOrPrevious(url, label, source) {
  try {
    return await fetchTitles(url, label);
  } catch (error) {
    const previous = previousTitles(source);
    if (previous.length) {
      console.error(`${label} unavailable, keeping previous titles: ${error.message}`);
      return previous;
    }
    throw error;
  }
}

async function fetchForbesTitles() {
  try {
    return await fetchTitles(FORBES_FEED_URL, "Forbes.ru");
  } catch (error) {
    console.error(`Forbes.ru RSS unavailable: ${error.message}`);
    try {
      const titles = await fetchTitles(FORBES_FALLBACK_URL, "Forbes.ru fallback");
      return titles.map((title) => title.replace(/\s+-\s+Forbes\.ru$/i, "").trim());
    } catch (fallbackError) {
      const previous = previousTitles("forbes");
      if (previous.length) {
        console.error(`Forbes.ru fallback unavailable, keeping previous titles: ${fallbackError.message}`);
        return previous;
      }
      throw fallbackError;
    }
  }
}

function dateRu(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.day}.${value.month}.${value.year}`;
}

function weekdayRu(date = new Date()) {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Moscow",
    weekday: "short"
  }).format(date);
  const index = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
  return WEEKDAYS_RU[index] || "Понедельник";
}

async function fetchWeatherRu() {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${WEATHER_LAT}` +
    `&longitude=${WEATHER_LON}&current=temperature_2m,relative_humidity_2m,weather_code` +
    `&timezone=Europe%2FMoscow`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status}`);
  }
  const payload = await response.json();
  const current = payload.current || {};
  const code = Number(current.weather_code);
  return {
    word: WEATHER_RU[code] || "Пасмурно",
    humidity: Number.isFinite(Number(current.relative_humidity_2m))
      ? Math.round(Number(current.relative_humidity_2m))
      : null
  };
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

const HEADLINE_CHUNK_BYTES = 128;
const HEADLINE_CHUNKS = 3;

function utf8Length(value) {
  return Buffer.byteLength(value, "utf8");
}

function splitHeadline(text, maxBytes = HEADLINE_CHUNK_BYTES, maxChunks = HEADLINE_CHUNKS) {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const chunks = [];
  let current = "";

  const pushCurrent = () => {
    if (current) {
      chunks.push(current);
      current = "";
    }
  };

  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (utf8Length(trial) <= maxBytes) {
      current = trial;
      continue;
    }
    pushCurrent();
    if (utf8Length(word) <= maxBytes) {
      current = word;
      continue;
    }
    let piece = "";
    for (const char of word) {
      if (piece && utf8Length(piece + char) > maxBytes) {
        chunks.push(piece);
        piece = char;
      } else {
        piece += char;
      }
    }
    current = piece;
  }
  pushCurrent();

  if (chunks.length > maxChunks) {
    const kept = chunks.slice(0, maxChunks - 1);
    let tail = chunks.slice(maxChunks - 1).join(" ");
    while (tail && utf8Length(tail) > maxBytes) {
      tail = tail.slice(0, -1);
    }
    kept.push(tail.trim());
    return kept;
  }

  while (chunks.length < maxChunks) {
    chunks.push("");
  }
  return chunks;
}

function rotationIndex(length, date = new Date()) {
  if (!length) return 0;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const slot = Math.floor((Number(value.hour) * 60 + Number(value.minute)) / 15);
  return slot % length;
}

function pickTitle(titles, date = new Date()) {
  if (!titles.length) return "";
  return titles[rotationIndex(titles.length, date)] || titles[0];
}

async function main() {
  const [habrTitles, vcTitles, forbesTitles, weather] = await Promise.all([
    fetchTitlesOrPrevious(HABR_FEED_URL, "Habr", "habr"),
    fetchTitlesOrPrevious(VC_FEED_URL, "vc.ru", "vc"),
    fetchForbesTitles(),
    fetchWeatherRu()
  ]);
  const groups = [
    { source: "habr", titles: habrTitles },
    { source: "vc", titles: vcTitles },
    { source: "forbes", titles: forbesTitles }
  ];
  const mixed = interleave(groups);
  const now = new Date();
  const selected = groups.map((group) => ({
    source: group.source,
    title: pickTitle(group.titles, now)
  }));

  const payload = {
    AppName: weekdayRu(now),
    DispData: [
      { AppTitle: "meta-weather", AppData: weather.word },
      { AppTitle: "meta-humidity", AppData: "Влажность" },
      { AppTitle: "meta-date", AppData: dateRu(now) },
      ...selected.flatMap((item) =>
        splitHeadline(item.title).map((chunk, index) => ({
          AppTitle: `chunk-${item.source}-${index + 1}`,
          AppData: chunk
        }))
      ),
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
  console.log(`Weekday: ${payload.AppName}; date: ${dateRu()}; weather: ${weather.word}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
