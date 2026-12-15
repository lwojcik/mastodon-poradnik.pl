import { renderBook } from "./render-book.js";
import { generateEpub } from "./epub.js";
import { generatePdf } from "./pdf.js";

// Usage: node scripts/generate-book.js [pdf] [epub]  (both when no argument is given)
const formats = { pdf: generatePdf, epub: generateEpub };
const requested = process.argv.slice(2);
const selected = requested.length ? requested : Object.keys(formats);

const unknown = selected.filter((format) => !formats[format]);
if (unknown.length) {
  console.error(`Unknown format: ${unknown.join(", ")}`);
  process.exit(1);
}

// The sources are rendered once and both files are made at the same time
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
