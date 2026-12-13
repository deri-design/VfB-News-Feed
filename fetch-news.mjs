import fs from "node:fs";

const RSS_URL = "https://www.vfb.de/templates/generated/1/raw/de.xml";

const decodeEntities = (str = "") =>
  str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

const stripHtml = (str = "") =>
  decodeEntities(str).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const getTag = (xml, tag) => {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeEntities(m[1]).trim() : "";
};

const getAttr = (xml, tag, attr) => {
  const m = xml.match(new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, "i"));
  return m ? decodeEntities(m[1]).trim() : "";
};

const res = await fetch(RSS_URL, {
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
  },
});

if (!res.ok) {
  throw new Error(`Feed fetch failed: ${res.status} ${res.statusText}`);
}

const xml = await res.text();
const rawItems = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];

const items = rawItems.map((block) => {
  const title = stripHtml(getTag(block, "title"));
  const link =
    stripHtml(getTag(block, "link")) || getAttr(block, "link", "href");
  const rawDesc =
    getTag(block, "description") ||
    getTag(block, "summary") ||
    getTag(block, "content:encoded") ||
    getTag(block, "content");
  const description = stripHtml(rawDesc);

  const rawDate =
    getTag(block, "pubDate") ||
    getTag(block, "published") ||
    getTag(block, "updated") ||
    getTag(block, "dc:date");
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const pubDate =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : rawDate;

  const thumbnail =
    getAttr(block, "enclosure", "url") ||
    getAttr(block, "media:content", "url") ||
    getAttr(block, "media:thumbnail", "url") ||
    getAttr(rawDesc, "img", "src") ||
    "";

  return {
    title,
    pubDate,
    link,
    thumbnail,
    description,
    enclosure: { link: thumbnail },
  };
});

if (!items.length) {
  throw new Error("Parsed 0 items from feed; keeping previous news.json.");
}

const output = {
  status: "ok",
  updatedAt: new Date().toISOString(),
  items,
};

fs.writeFileSync("news.json", JSON.stringify(output, null, 2), "utf8");
console.log(`Saved ${items.length} news items.`);
