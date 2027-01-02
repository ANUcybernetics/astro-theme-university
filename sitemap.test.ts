import { describe, expect } from "vitest";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeSitemap } from "./sitemap.js";
import { fsTest } from "./test-utils.js";

const site = "https://example.edu";

/** The addresses listed for a site whose built files have these `<head>`s.
 *  Every one is a page Astro built, except those under `static/`. */
async function listed(dir: string, heads: Record<string, string>, base = "/") {
  for (const [file, head] of Object.entries(heads)) {
    await mkdir(dirname(join(dir, file)), { recursive: true });
    await writeFile(join(dir, file), `<html><head>${head}</head><body></body></html>`);
  }
  const pathnames = Object.keys(heads)
    .filter((file) => !file.startsWith("static/"))
    .map((file) => file.replace(/index\.html$/, "").replace(/404\.html$/, "404/"));
  const count = await writeSitemap(dir, pathnames, { base, site });
  const xml = await readFile(join(dir, "sitemap.xml"), "utf-8");
  const addresses = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), (match) => match[1]);
  expect(addresses).toHaveLength(count);
  return addresses;
}

const canonical = (url: string) => `<link rel="canonical" href="${url}">`;

describe("writeSitemap", () => {
  fsTest("lists originals, and leaves out copies and hidden pages", async ({ tmpDir }) => {
    expect(
      await listed(tmpDir, {
        "index.html": canonical(`${site}/`),
        "en/sorting/index.html": canonical(`${site}/en/sorting/`),
        "es/sorting/index.html": canonical(`${site}/en/sorting/`),
        "es/searching/index.html": `<meta name="robots" content="noindex">${canonical(`${site}/es/searching/`)}`,
        "post/index.html": canonical("https://example.org/post/"),
        "404.html": canonical(`${site}/404/`),
        "de/404.html": canonical(`${site}/de/404/`),
      }),
    ).toEqual([`${site}/`, `${site}/en/sorting/`]);
  });

  fsTest("lists a page with no canonical link, such as a deck", async ({ tmpDir }) => {
    expect(
      await listed(tmpDir, { "decks/week-1/index.html": "", "about.html": "" }, "/course/"),
    ).toEqual([`${site}/course/about`, `${site}/course/decks/week-1/`]);
  });

  fsTest("lists a page built as a file, whatever `trailingSlash` is", async ({ tmpDir }) => {
    const address = `${site}/about.html`;
    await writeFile(join(tmpDir, "about.html"), `<head>${canonical(address)}</head>`);
    for (const pathname of ["about", "about/"]) {
      await writeSitemap(tmpDir, [pathname], { base: "/", site });
      expect(await readFile(join(tmpDir, "sitemap.xml"), "utf-8")).toContain(
        `<loc>${address}</loc>`,
      );
    }
  });

  fsTest("leaves out HTML files that aren't pages", async ({ tmpDir }) => {
    expect(await listed(tmpDir, { "index.html": "", "static/demo/index.html": "" })).toEqual([
      `${site}/`,
    ]);
  });

  fsTest("writes addresses as the canonical link has them", async ({ tmpDir }) => {
    expect(
      await listed(tmpDir, {
        "māori/index.html": canonical(`${site}/m%C4%81ori/`),
        "q&a/index.html": canonical(`${site}/q&amp;a/`),
      }),
    ).toEqual([`${site}/m%C4%81ori/`, `${site}/q&amp;a/`]);
  });
});
