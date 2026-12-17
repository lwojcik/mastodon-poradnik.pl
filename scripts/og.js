import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer";

const root = path.join(import.meta.dirname, "..");
const fontsDir = path.join(root, "assets-src", "fonts");
const outputDir = path.join(root, "_site", "og");
const logo = fs.readFileSync(
  path.join(root, "content", "_includes", "svg", "logo.svg"),
  "utf8"
);

// Source Serif 4 is bundled so the images look the same on every machine
const ranges = {
  latin:
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext":
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
};

const fontFaces = Object.entries(ranges)
  .flatMap(([subset, range]) =>
    [400, 700].map((weight) => {
      const file = path.join(
        fontsDir,
        `source-serif-4-${subset}-${weight}.woff2`
      );
      const data = fs.readFileSync(file).toString("base64");
      return `@font-face { font-family: "Source Serif 4"; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}) format("woff2"); unicode-range: ${range}; }`;
    })
  )
  .join("\n");

const escapeHtml = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Longer titles get a smaller font so they fit
const titleSize = (title) =>
  title.length <= 45
    ? 84
    : title.length <= 80
      ? 68
      : title.length <= 120
        ? 56
        : 46;

const card = ({ title, isDefault }, siteTitle, siteUrl) => `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><style>
${fontFaces}
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; padding: 72px 80px; display: flex; flex-direction: column; justify-content: space-between; background: #fffdf8; color: #1d1d1f; font-family: "Source Serif 4", serif; }
svg { height: 72px; width: 72px; }
h1 { font-size: ${isDefault ? 72 : titleSize(title)}px; line-height: 1.15; font-weight: 700; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; }
footer { display: flex; justify-content: space-between; align-items: baseline; padding-top: 28px; border-top: 2px solid #dcd8cf; font-size: 30px; color: #5c5c61; }
</style></head><body>
${logo}
<h1>${escapeHtml(title)}</h1>
<footer><span>${isDefault ? "" : escapeHtml(siteTitle)}</span><span>${escapeHtml(new URL(siteUrl).host)}</span></footer>
</body></html>`;

export const generateOgImages = async (pages, siteConfig) => {
  console.log("Generating social preview images...");
  const cards = JSON.parse(pages.get("/og.json"));
  const { title: siteTitle, url: siteUrl } = siteConfig.translation;
  fs.mkdirSync(outputDir, { recursive: true });

  const browser = await puppeteer.launch({
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 630 });
    for (const { slug, title } of cards) {
      await page.setContent(
        card({ title, isDefault: slug === "default" }, siteTitle, siteUrl),
        { waitUntil: "load" }
      );
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(outputDir, `${slug}.png`) });
    }
  } finally {
    await browser.close();
  }
};
