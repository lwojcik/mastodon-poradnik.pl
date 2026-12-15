import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RenderPlugin } from "@11ty/eleventy";
import * as pagefind from "pagefind";
import markdownIt from "markdown-it";
import { minify } from "html-minifier-terser";
import { parse } from "node-html-parser";
import siteConfig from "./content/_data/siteConfig.json" with { type: "json" };
import orderedQuestionSlugs from "./content/_data/orderedQuestionSlugs.json" with { type: "json" };

const MARKDOWN_OPTIONS = {
  html: true,
  xhtmlOut: true,
  // linkify: true,
  typographer: true,
  breaks: true
};

// Some questions link to images on GitHub that are also shipped in assets/images.
// Use the local copies so the site, PDF and EPUB don't depend on GitHub.
const imagesDir = path.join(import.meta.dirname, "assets", "images");
const githubImage =
  /https:\/\/raw\.githubusercontent\.com\/lwojcik\/Mastodon-Poradnik\/(?:main|legacy)\/(?:assets\/images\/)?([\w.-]+)/g;
const useLocalImages = (content, toUrl) =>
  content.replace(githubImage, (url, file) =>
    fs.existsSync(path.join(imagesDir, file)) ? toUrl(file) : url
  );

export default function (eleventyConfig) {
  eleventyConfig.addLayoutAlias("base", "layouts/base.njk");
  eleventyConfig.addLayoutAlias("full", "layouts/full.njk");
  eleventyConfig.addLayoutAlias("question", "layouts/question.njk");

  eleventyConfig.setLibrary("md", markdownIt(MARKDOWN_OPTIONS));

  const rewriteLocalLinks = (content, rewrite) => {
    const root = parse(content);

    root.querySelectorAll("a").forEach((link) => {
      if (!link.classList.contains("skip-localizing")) {
        const href = link.getAttribute("href");
        if (href && href.startsWith("/")) {
          link.setAttribute("href", rewrite(href));
        }
      }
    });

    return root.toString();
  };

  // Single-page versions (web and PDF): questions are anchors on the same page
  eleventyConfig.addFilter("localizeLinks", (content) =>
    rewriteLocalLinks(content, (href) => `#${href.replace(/\//g, "")}`)
  );

  // EPUB: every question is a separate file named after its slug
  eleventyConfig.addFilter("localizeLinksForEpub", (content) =>
    rewriteLocalLinks(content, (href) => {
      const slug = href.replace(/\//g, "");
      return orderedQuestionSlugs.includes(slug)
        ? `${slug}.xhtml`
        : new URL(href, siteConfig.translation.url).href;
    })
  );

  eleventyConfig.addFilter("filterHtmlForEpub", (content) => {
    return content.replace(/"/g, '\\"').replace(/(\r\n|\n|\r)/gm, "");
  });

  // External links open in the same tab and get a rel attribute
  const isExternal = /^(([a-z]+:)(?!\/\/mastodon-poradnik.pl)|(\/\/))/i;
  eleventyConfig.addTransform("externalLinks", (content, outputPath) => {
    if (!outputPath || !outputPath.endsWith(".html")) return content;
    return content.replace(/<a\s[^>]*?href="([^"]*)"[^>]*>/gi, (tag, href) =>
      isExternal.test(href)
        ? tag.replace(
            />$/,
            ' target="_self" rel="external noopener noreferrer">'
          )
        : tag
    );
  });

  eleventyConfig.addTransform("localImages", (content, outputPath) =>
    outputPath && outputPath.endsWith(".html")
      ? useLocalImages(content, (file) => `/images/${file}`)
      : content
  );

  // EPUB images are read from disk
  eleventyConfig.addFilter("localImagesForEpub", (content) =>
    useLocalImages(
      content,
      (file) => pathToFileURL(path.join(imagesDir, file)).href
    )
  );

  // Search index: created once when the project is built or started,
  // not again when files change while `npm start` is watching
  let indexed = false;
  eleventyConfig.on("eleventy.after", async ({ dir, outputMode }) => {
    if (outputMode !== "fs" || indexed) return;
    indexed = true;
    const { index } = await pagefind.createIndex();
    await index.addDirectory({ path: dir.output });
    await index.writeFiles({ outputPath: path.join(dir.output, "pagefind") });
    await pagefind.close();
  });

  // Define passthrough for assets
  eleventyConfig.addPassthroughCopy({
    assets: "./"
  });

  eleventyConfig.addTransform("htmlmin", async function (content, outputPath) {
    if (outputPath && outputPath.endsWith(".html")) {
      return await minify(content, {
        useShortDoctype: true,
        removeComments: true,
        collapseWhitespace: true
      });
    }
    return content;
  });

  eleventyConfig.addCollection("questionDataObject", function (collectionApi) {
    const data = {};
    const targetCollection = collectionApi.getFilteredByTag("question");

    targetCollection.forEach((el) => {
      const slug = el.data.slug;
      data[slug] = el;
    });

    return data;
  });

  eleventyConfig.addCollection("epubDataObject", function (collectionApi) {
    const data = {};
    const targetCollection = collectionApi.getFilteredByTag("epub-meta");

    targetCollection.forEach((el) => {
      const slug = el.data.slug;
      data[slug] = el;
    });

    return data;
  });

  eleventyConfig.addCollection("questionDataArray", (collectionApi) => {
    const data = [];
    const targetCollection = collectionApi.getFilteredByTag("question");

    orderedQuestionSlugs.forEach((questionSlug) => {
      const element = targetCollection.find(
        (item) => item.data.slug === questionSlug
      );
      data.push(element);
    });

    return data;
  });

  // Provides the renderContent filter used by the Markdown versions
  eleventyConfig.addPlugin(RenderPlugin);

  // Question source without front matter, for the Markdown versions (llms.txt)
  eleventyConfig.addFilter("rawMarkdown", (inputPath) =>
    fs
      .readFileSync(inputPath, "utf8")
      .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
      .replaceAll("](/", `](${siteConfig.translation.url}/`)
      // plain emoji instead of the accessible HTML span
      .replace(/\{% emoji "([^"]+)"(?:, "[^"]*")? %\}/g, "$1")
  );

  // Headings one level deeper, outside of code blocks
  eleventyConfig.addFilter("demoteHeadings", (markdown) => {
    let inCode = false;
    return markdown
      .split("\n")
      .map((line) => {
        if (/^\s*(```|~~~)/.test(line)) inCode = !inCode;
        return !inCode && /^#{1,5} /.test(line) ? `#${line}` : line;
      })
      .join("\n");
  });

  eleventyConfig.addFilter("findIndexBySlug", (collection = [], value) =>
    collection.findIndex((item) => item.data.slug === value)
  );

  const dateFormat = new Intl.DateTimeFormat("pl", { dateStyle: "long" });
  eleventyConfig.addFilter(
    "readableDate",
    (date) => `${dateFormat.format(date)} r.`
  );

  // Pages listing the questions are as fresh as the newest question
  eleventyConfig.addFilter(
    "latestDate",
    (collection = []) =>
      new Date(Math.max(...collection.map((item) => item.date)))
  );

  eleventyConfig.addFilter("getByIndex", (collection = [], value) => {
    if (value < 0) return null;
    return collection[value];
  });

  eleventyConfig.addFilter(
    "alwaysProductionUrl",
    (path) => new URL(path, siteConfig.translation.url)
  );

  eleventyConfig.addShortcode("currentYear", () =>
    new Date().getFullYear().toString()
  );

  // Emoji with a description for screen readers: {% emoji "⬇️", "strzałka w dół" %}
  eleventyConfig.addShortcode(
    "emoji",
    (symbol, label) =>
      `<span ${label ? `aria-label="${label}"` : 'aria-hidden="true"'} class="eleventy-emoji" role="img">${symbol}</span>`
  );

  return {
    dir: {
      input: "content"
    }
  };
}
