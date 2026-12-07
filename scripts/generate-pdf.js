import path from "node:path";
import fs from "node:fs";
import puppeteer from "puppeteer";
import siteConfig from "../content/_data/siteConfig.json" with { type: "json" };

const generatePdf = async () => {
  console.log("Generating PDF file...");

  const rootPath = path.join(import.meta.dirname, "..", "_site");

  const htmlContentPath = path.join(rootPath, "czytaj", "czytaj-pdf.html");

  const content = fs.readFileSync(htmlContentPath, {
    encoding: "utf8",
    flag: "r"
  });

  const options = {
    format: siteConfig.pdf.format,
    path: path.join(rootPath, siteConfig.pdf.fileName),
    margin: {
      top: "2.2cm",
      bottom: "2.2cm",
      left: "1.5cm",
      right: "1.5cm"
    },
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: "<div/>",
    footerTemplate:
      '<div style="text-align: right;width: 297mm;font-size: 10px;"><span style="margin-right: 1cm">str. <span class="pageNumber"></span> z <span class="totalPages"></span></span></div>'
  };

  const browser = await puppeteer.launch({
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  try {
    const page = await browser.newPage();
    await page.setContent(content, { waitUntil: "networkidle0" });
    await page.pdf(options);
  } finally {
    await browser.close();
  }
};

generatePdf();
