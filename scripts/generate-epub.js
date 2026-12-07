import { EPub } from "@lesjoursfr/html-to-epub";
import fs from "node:fs";
import path from "node:path";
import siteConfig from "../content/_data/siteConfig.json" with { type: "json" };

const jsonPath = path.join(import.meta.dirname, "..", "_site", "czytaj", "epub.json");
const epubPath = path.join(import.meta.dirname, "..", "_site", siteConfig.epub.fileName);

const generateEpub = async () => {
  console.log("Generating EPUB file...");
  const content = fs.readFileSync(jsonPath, {
    encoding: "utf8",
    flag: "r"
  });

  const { epub: epubConfig } = siteConfig;

  await new EPub(
    {
      ...epubConfig,
      verbose: true,
      customNcxTocTemplatePath: path.join(import.meta.dirname, "epub-toc.ncx.ejs"),
      content: JSON.parse(content)
    },
    epubPath
  ).render();
};

generateEpub();
