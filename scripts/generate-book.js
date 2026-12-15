import { renderBook } from "./render-book.js";
import { generateEpub } from "./epub.js";
import { generateOgImages } from "./og.js";
import { generatePdf } from "./pdf.js";
import siteConfig from "../content/_data/siteConfig.json" with { type: "json" };

// Usage: node scripts/generate-book.js [pdf] [epub] [og]  (all when no argument is given)
const formats = {
  pdf: generatePdf,
  epub: generateEpub,
  og: (pages) => generateOgImages(pages, siteConfig)
};
const requested = process.argv.slice(2);
const selected = requested.length ? requested : Object.keys(formats);

const unknown = selected.filter((format) => !formats[format]);
if (unknown.length) {
  console.error(`Unknown format: ${unknown.join(", ")}`);
  process.exit(1);
}

// The sources are rendered once and everything is made at the same time
const pages = await renderBook();
const results = await Promise.allSettled(
  selected.map((format) => formats[format](pages))
);

results.forEach((result, index) => {
  if (result.status === "rejected") {
    console.error(`Generating ${selected[index]} failed:`, result.reason);
    process.exitCode = 1;
  }
});
