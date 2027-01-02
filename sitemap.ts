import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseHTML } from "linkedom";
import {
  decodePath,
  listDistFiles,
  pageUrlPath,
  readSearchLinks,
  servedFile,
  sitePath,
  withoutTrailingSlash,
} from "./link-checker.js";

/** The most addresses one sitemap can hold (https://www.sitemaps.org/protocol.html). */
const MAX_ADDRESSES = 50_000;

/**
 * Write `sitemap.xml`, listing each page under its canonical address. A page
 * that is hidden from search, or that names another page as its original, is
 * left out.
 *
 * @param pathnames the pages Astro built, as its `astro:build:done` hook gives
 *   them; an HTML file copied from `public/` isn't one
 * @returns the number of pages listed
 */
export async function writeSitemap(
  distDir: string,
  pathnames: readonly string[],
  { base, site }: { base: string; site: string },
): Promise<number> {
  const distFiles = await listDistFiles(distDir);
  const addresses: string[] = [];
  for (const pathname of pathnames) {
    // The slash follows `trailingSlash`, whichever file `build.format` writes.
    const file = servedFile(withoutTrailingSlash(`/${decodePath(pathname)}`), distFiles);
    if (!file) continue;
    const html = await readFile(join(distDir, file), "utf-8");
    const { document } = parseHTML(html.slice(0, html.indexOf("</head>")));
    const canonicals = readSearchLinks(document, file)?.canonicals;
    const isOriginal = canonicals?.every((link) => {
      const path = sitePath(link, base, site);
      return path !== undefined && servedFile(path, distFiles) === file;
    });
    if (!isOriginal) continue;
    const ownAddress = new URL(base.replace(/\/$/, "") + pageUrlPath(file), site).href;
    addresses.push(canonicals?.[0] ?? ownAddress);
  }
  if (addresses.length > MAX_ADDRESSES) {
    throw new Error(
      `sitemap.xml would list ${addresses.length} pages, and a sitemap holds ${MAX_ADDRESSES}. ` +
        "Pass `sitemap: false` to universityTheme() and use @astrojs/sitemap, which splits it.",
    );
  }
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    // `&` is the one character with a meaning in XML that a URL leaves as it is.
    ...addresses.toSorted().map((url) => `<url><loc>${url.replaceAll("&", "&amp;")}</loc></url>`),
    "</urlset>\n",
  ].join("\n");
  await writeFile(join(distDir, "sitemap.xml"), xml);
  return addresses.length;
}
