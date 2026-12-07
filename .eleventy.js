import markdownIt from "markdown-it";
import { minify } from "html-minifier-terser";
import { format } from "date-fns";
import { pl } from "date-fns/locale";
import { parse } from "node-html-parser";
import externalLinks from "eleventy-plugin-external-links";
import emoji from "eleventy-plugin-emoji";
import siteConfig from "./content/_data/siteConfig.json" with { type: "json" };
import orderedQuestionSlugs from "./content/_data/orderedQuestionSlugs.json" with { type: "json" };

const MARKDOWN_OPTIONS = {
  html: true,
  xhtmlOut: true,
  // linkify: true,
  typographer: true,
  breaks: true
};

export default function (eleventyConfig) {
  eleventyConfig.addLayoutAlias("base", "layouts/base.njk");
  eleventyConfig.addLayoutAlias("full", "layouts/full.njk");
  eleventyConfig.addLayoutAlias("question", "layouts/question.njk");

  eleventyConfig.setLibrary("md", markdownIt(MARKDOWN_OPTIONS));

  eleventyConfig.addFilter("toHTML", (str) => {
    return new markdownIt(MARKDOWN_OPTIONS).renderInline(str);
  });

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

  eleventyConfig.addPlugin(externalLinks, {
    name: "external-links", // Plugin name
    regex: /^(([a-z]+:)(?!\/\/mastodon-poradnik.pl)|(\/\/))/i, // Regex that test if href is external
    target: "_self", // 'target' attribute for external links
    rel: "external noopener noreferrer", // 'rel' attribute for external links
    extensions: [".html"], // Extensions to apply transform to
    includeDoctype: true // Default to include '<!DOCTYPE html>' at the beginning of the file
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

  // eleventyConfig.addTransform("localLinks", (content, outputPath) => {
  //   if (outputPath && outputPath.endsWith("czytaj/index.html")) {
  //     const root = parse(content);
  //     const links = root.querySelectorAll("a");
  //     links.forEach((link) => {
  //       if (!link.classList.contains("skip-localizing")) {
  //         const href = link.getAttribute("href");
  //         if (href && href.startsWith("/")) {
  //           const newHref = `#${href.replace(/\//g, "")}`;
  //           link.setAttribute("href", newHref);
  //         }
  //       }
  //     });
  //     const newContent = root.toString();
  //     return newContent;
  //   }
  //   return content;
  // });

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

  eleventyConfig.addFilter("findIndexBySlug", (collection = [], value) =>
    collection.findIndex((item) => item.data.slug === value)
  );

  eleventyConfig.addFilter("readableDate", (date) =>
    format(date, "d MMMM yyyy 'r.'", {
      locale: pl
    })
  );

  // Pages listing the questions are as fresh as the newest question
  eleventyConfig.addFilter("latestDate", (collection = []) =>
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

  eleventyConfig.addPlugin(emoji);

  return {
    dir: {
      input: "content"
    }
  };
};
