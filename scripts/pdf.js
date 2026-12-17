import path from "node:path";
import fs from "node:fs";
import http from "node:http";
import puppeteer from "puppeteer";
import siteConfig from "../content/_data/siteConfig.json" with { type: "json" };

const siteRoot = path.join(import.meta.dirname, "..", "_site");
const sourceUrl = "/czytaj/czytaj-pdf.html";

// The PDF source is rendered here, the rest (CSS, images) comes from the built site
const serve = (source) =>
  new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const { pathname } = new URL(request.url, "http://x");
      if (pathname === sourceUrl) {
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(source);
        return;
      }
      fs.readFile(path.join(siteRoot, pathname), (error, data) => {
        response.statusCode = error ? 404 : 200;
        response.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });

export const generatePdf = async (pages) => {
  console.log("Generating PDF file...");

  const source = pages.get(sourceUrl);
  const server = await serve(source);
  const browser = await puppeteer.launch({
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}${sourceUrl}`, {
      waitUntil: "networkidle0"
    });
    await page.pdf({
      format: siteConfig.pdf.format,
      path: path.join(siteRoot, siteConfig.pdf.fileName),
      margin: { top: "2.2cm", bottom: "2.2cm", left: "1.5cm", right: "1.5cm" },
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: "<div/>",
      footerTemplate:
        '<div style="text-align: right;width: 297mm;font-size: 10px;"><span style="margin-right: 1cm">str. <span class="pageNumber"></span> z <span class="totalPages"></span></span></div>'
    });
  } finally {
    await browser.close();
    server.close();
  }
};
