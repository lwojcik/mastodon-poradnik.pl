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

  // Description, Open Graph and structured data (JSON-LD) for every page
  const escapeHtml = (text) =>
    text
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");

  // Block elements become line breaks, inline tags just disappear
  const plainText = (html) =>
    html
      .replace(/<\/(p|li|h[1-6]|blockquote|pre|tr)>|<br\s*\/?>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&rarr;/g, "→")
      .replace(/&larr;/g, "←")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/[ \t]+/g, " ")
      .replace(/ ?\n ?/g, "\n")
      .replace(/\n{2,}/g, "\n")
      .trim();

  const oneLine = (text) => text.replace(/\s+/g, " ").trim();

  const excerpt = (text, length = 160) => {
    if (text.length <= length) return text;
    return `${text.slice(0, length).replace(/\s+\S*$/, "")}…`;
  };

  eleventyConfig.addShortcode("seo", function () {
    const { title, slug, tags, collections, page } = this.ctx;
    const { meta, translation, original } = siteConfig;
    const isQuestion = Array.isArray(tags) && tags.includes("question");
    const url = new URL(`${slug ?? ""}${slug ? "/" : ""}`, translation.url)
      .href;
    const pageTitle = title ? `${title} - ${meta.title}` : meta.title;
    const answer = isQuestion
      ? plainText(collections.questionDataObject[slug].templateContent)
      : "";
    // The description is the start of the answer: paragraphs only, no headings
    const paragraphs = isQuestion
      ? [
          ...collections.questionDataObject[slug].templateContent.matchAll(
            /<p[^>]*>(.*?)<\/p>/gs
          )
        ]
          .map(([, html]) => oneLine(plainText(html)))
          .join(" ")
      : "";
    const description = isQuestion
      ? excerpt(paragraphs || answer)
      : meta.description;

    const tag = (attributes) =>
      `<meta ${Object.entries(attributes)
        .map(([name, value]) => `${name}="${escapeHtml(value)}"`)
        .join(" ")}>`;

    // Social preview image: one per question, a shared one for other pages
    const image = `${translation.url}/og/${isQuestion ? slug : "default"}.png`;

    const tags_ = [
      tag({ name: "description", content: description }),
      tag({ property: "og:site_name", content: meta.title }),
      tag({ property: "og:locale", content: "pl_PL" }),
      tag({ property: "og:type", content: isQuestion ? "article" : "website" }),
      tag({ property: "og:title", content: title || meta.title }),
      tag({ property: "og:description", content: description }),
      tag({ property: "og:url", content: url }),
      tag({ property: "og:image", content: image }),
      tag({ property: "og:image:width", content: "1200" }),
      tag({ property: "og:image:height", content: "630" }),
      tag({ property: "og:image:alt", content: title || translation.title }),
      tag({ name: "twitter:card", content: "summary_large_image" })
    ];

    const structured = [];
    if (isQuestion) {
      const modified = new Date(page.date).toISOString();
      structured.push(
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: title,
          description,
          image,
          url,
          mainEntityOfPage: url,
          inLanguage: "pl",
          dateModified: modified,
          author: {
            "@type": "Person",
            name: translation.author.name,
            url: translation.author.url
          },
          license: translation.license.url,
          isBasedOn: {
            "@type": "CreativeWork",
            name: original.title,
            url: original.url,
            author: { "@type": "Person", name: original.author.name }
          }
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          inLanguage: "pl",
          mainEntity: [
            {
              "@type": "Question",
              name: title,
              acceptedAnswer: { "@type": "Answer", text: answer }
            }
          ]
        }
      );
    } else if (!slug) {
      structured.push({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: translation.title,
        url: translation.url,
        inLanguage: "pl",
        potentialAction: {
          "@type": "SearchAction",
          target: `${translation.url}/?q={search_term_string}`,
          "query-input": "required name=search_term_string"
        }
      });
    }

    const json = structured.length
      ? `<script type="application/ld+json">${JSON.stringify(structured).replaceAll("<", "\\u003c")}</script>`
      : "";
    return [...tags_, json].filter(Boolean).join("\n    ");
  });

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
