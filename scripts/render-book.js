import path from "node:path";
import Eleventy from "@11ty/eleventy";

const root = path.join(import.meta.dirname, "..");

// Renders the PDF and EPUB sources in memory. They are not part of the published
// site: their templates only get a permalink when BOOK_BUILD is set.
export const renderBook = async () => {
  process.env.BOOK_BUILD = "1";
  const eleventy = new Eleventy(
    path.join(root, "content"),
    path.join(root, "_site"),
    {
      configPath: path.join(root, ".eleventy.js"),
      quietMode: true
    }
  );
  const pages = await eleventy.toJSON();
  return new Map(pages.map((page) => [page.url, page.content]));
};
