import { EPub } from "@lesjoursfr/html-to-epub";
import path from "node:path";
import siteConfig from "../content/_data/siteConfig.json" with { type: "json" };

const root = path.join(import.meta.dirname, "..");
const epubPath = path.join(root, "_site", siteConfig.epub.fileName);

export const generateEpub = async (pages) => {
  console.log("Generating EPUB file...");
  const content = pages.get("/czytaj/epub.json");
  const { epub: epubConfig } = siteConfig;

  await new EPub(
    {
      ...epubConfig,
      cover: path.join(root, epubConfig.cover),
      verbose: true,
      customNcxTocTemplatePath: path.join(
        import.meta.dirname,
        "epub-toc.ncx.ejs"
      ),
      content: JSON.parse(content)
    },
    epubPath
  ).render();
};
