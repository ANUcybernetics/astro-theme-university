import { parseHTML } from "linkedom";
import { describe, expect, test } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { checkLinks, checkPageLinks, collectHtmlFiles, pageUrlPath } from "./link-checker.js";
import { fsTest } from "./test-utils.js";

describe("collectHtmlFiles", () => {
  fsTest("finds all html files recursively", async ({ tmpDir }) => {
    await mkdir(join(tmpDir, "about"), { recursive: true });
    await writeFile(join(tmpDir, "index.html"), "<html></html>");
    await writeFile(join(tmpDir, "about", "index.html"), "<html></html>");
    await writeFile(join(tmpDir, "style.css"), "body {}");

    const files = await collectHtmlFiles(tmpDir);
    expect(files).toHaveLength(2);
    expect(files.every((f) => f.endsWith(".html"))).toBe(true);
  });

  fsTest("returns empty array for directory with no html files", async ({ tmpDir }) => {
    await writeFile(join(tmpDir, "readme.md"), "# Hello");

    const files = await collectHtmlFiles(tmpDir);
    expect(files).toHaveLength(0);
  });
});

describe("pageUrlPath", () => {
  test("maps built files to the URL paths they serve", () => {
    expect(pageUrlPath("index.html")).toBe("/");
    expect(pageUrlPath("about/index.html")).toBe("/about/");
    expect(pageUrlPath("about.html")).toBe("/about");
    expect(pageUrlPath("404.html")).toBe("/404");
  });
});

const DIST = new Set([
  "index.html",
  "about/index.html",
  "notes.html",
  "images/x.avif",
  "files/syllabus.pdf",
  "blog/first post/index.html",
]);

const check = (html: string, options = {}, page = "/") =>
  checkPageLinks(parseHTML(html).document, page, DIST, { base: "", ...options });

describe("checkPageLinks", () => {
  test("passes links to pages and assets that exist", () => {
    const html =
      '<a href="/">home</a><a href="/about/">about</a><a href="/about">about</a>' +
      '<a href="/notes">notes</a><a href="/files/syllabus.pdf">pdf</a>' +
      '<img src="/images/x.avif" alt=""><a href="/about/?q=1#team">q</a>' +
      '<a href="/blog/first%20post/">encoded</a>';
    expect(check(html)).toEqual([]);
  });

  test("reports links to pages and assets that don't exist", () => {
    const html = '<a href="/missing/">x</a><img src="/images/y.avif" alt="">';
    expect(check(html)).toEqual([
      { page: "/", link: "/missing/", problem: "missing" },
      { page: "/", link: "/images/y.avif", problem: "missing" },
    ]);
  });

  test("a directory without an index page is missing", () => {
    expect(check('<a href="/images/">x</a>')).toEqual([
      { page: "/", link: "/images/", problem: "missing" },
    ]);
  });

  test("resolves relative links against the page", () => {
    expect(check('<a href="../notes">up</a><a href="x/">x</a>', {}, "/about/")).toEqual([
      { page: "/about/", link: "x/", problem: "missing" },
    ]);
  });

  test("ignores fragments, external and non-http links", () => {
    const html =
      '<a href="#main">skip</a><a href="https://www.example.edu/">ext</a>' +
      '<a href="//example.com/x">pr</a><a href="mailto:x@example.com">mail</a>' +
      '<a href="tel:+61000000000">tel</a><img src="data:image/png;base64,AA==" alt="">';
    expect(check(html)).toEqual([]);
  });

  test("counts a link to a redirect source as resolved", () => {
    const html = '<a href="/old/">old</a><a href="/older">older</a>';
    expect(check(html, { redirects: { "/old": "/about/", "/older/": "/about/" } })).toEqual([]);
  });

  test("reports each broken link once per page", () => {
    expect(check('<a href="/gone/">a</a><a href="/gone/">b</a>')).toHaveLength(1);
  });

  describe("trailingSlash", () => {
    test("always: page links end in a slash, files keep their extension", () => {
      const html =
        '<a href="/about">a</a><a href="/about/">b</a><a href="/files/syllabus.pdf">c</a>';
      expect(check(html, { trailingSlash: "always" })).toEqual([
        { page: "/", link: "/about", problem: "trailing-slash" },
      ]);
    });

    test("never: page links other than the root have no trailing slash", () => {
      const html = '<a href="/">a</a><a href="/about/">b</a><a href="/about">c</a>';
      expect(check(html, { trailingSlash: "never" })).toEqual([
        { page: "/", link: "/about/", problem: "trailing-slash" },
      ]);
    });
  });

  describe("under a base path", () => {
    const base = "/courses/comp4020";

    test("strips the base before looking a link up", () => {
      const html =
        '<a href="/courses/comp4020/">home</a><a href="/courses/comp4020">home</a>' +
        '<a href="/courses/comp4020/about/">about</a><img src="/courses/comp4020/images/x.avif" alt="">';
      expect(check(html, { base })).toEqual([]);
      expect(check(html, { base: `${base}/` })).toEqual([]);
    });

    test("reports root-absolute links that escape the base", () => {
      const html = '<a href="/about/">about</a><img src="/images/x.avif" alt="">';
      expect(check(html, { base })).toEqual([
        { page: "/", link: "/about/", problem: "outside-base" },
        { page: "/", link: "/images/x.avif", problem: "outside-base" },
      ]);
    });

    test("reports missing targets under the base", () => {
      expect(check('<a href="/courses/comp4020/gone/">x</a>', { base })).toEqual([
        { page: "/", link: "/courses/comp4020/gone/", problem: "missing" },
      ]);
    });

    test("matches redirects without the base", () => {
      expect(
        check('<a href="/courses/comp4020/old/">old</a>', { base, redirects: { "/old/": "/" } }),
      ).toEqual([]);
    });
  });
});

describe("checkLinks", () => {
  fsTest("checks every built page against the files in dist", async ({ tmpDir }) => {
    await mkdir(join(tmpDir, "crits"), { recursive: true });
    await mkdir(join(tmpDir, "images"), { recursive: true });
    await writeFile(join(tmpDir, "images", "x.avif"), "");
    await writeFile(
      join(tmpDir, "index.html"),
      '<a href="/site/crits/">ok</a><img src="/site/images/x.avif" alt="">',
    );
    await writeFile(
      join(tmpDir, "crits", "index.html"),
      '<a href="/topics/x/">bad</a><a href="/site/gone/">gone</a>',
    );

    const { checked, violations } = await checkLinks(tmpDir, { base: "/site/" });
    expect(checked).toBe(2);
    expect(violations).toEqual([
      { page: "/crits/", link: "/topics/x/", problem: "outside-base" },
      { page: "/crits/", link: "/site/gone/", problem: "missing" },
    ]);
  });
});

describe("checkLinks: canonical and language links", () => {
  const site = "https://example.edu";
  const canonical = (path: string) => `<link rel="canonical" href="${site}${path}">`;
  const languages = (...locales: string[]) =>
    locales
      .map((l) => `<link rel="alternate" hreflang="${l}" href="${site}/${l}/sorting/">`)
      .join("");

  /** What the check reports for a site whose pages have these `<head>`s. */
  async function checkSite(dir: string, heads: Record<string, string>, options = {}) {
    for (const [file, head] of Object.entries(heads)) {
      await mkdir(dirname(join(dir, file)), { recursive: true });
      await writeFile(join(dir, file), `<html><head>${head}</head><body></body></html>`);
    }
    const { violations } = await checkLinks(dir, { base: "/", site, ...options });
    return violations;
  }

  fsTest("passes translations that list each other, and a copy of one", async ({ tmpDir }) => {
    const xDefault = `<link rel="alternate" hreflang="x-default" href="${site}/en/sorting/">`;
    const all = languages("en", "de") + xDefault;
    expect(
      await checkSite(tmpDir, {
        "en/sorting/index.html": canonical("/en/sorting/") + all,
        "de/sorting/index.html": canonical("/de/sorting/") + all,
        "es/sorting/index.html": canonical("/en/sorting/"),
      }),
    ).toEqual([]);
  });

  fsTest("reports a second canonical link", async ({ tmpDir }) => {
    expect(
      await checkSite(tmpDir, {
        "en/sorting/index.html": canonical("/en/sorting/"),
        "es/sorting/index.html": canonical("/es/sorting/") + canonical("/en/sorting/"),
      }),
    ).toEqual([{ page: "/es/sorting/", link: `${site}/en/sorting/`, problem: "second-canonical" }]);
  });

  fsTest("reports a canonical link to a page that isn't an original", async ({ tmpDir }) => {
    expect(
      await checkSite(tmpDir, {
        "en/sorting/index.html": canonical("/en/sorting/"),
        "de/sorting/index.html": canonical("/en/sorting/"),
        "de/sorting/embed/index.html": canonical("/de/sorting/"),
        "es/sorting/index.html": '<meta name="robots" content="noindex">',
        "es/sorting/embed/index.html": canonical("/es/sorting/"),
      }),
    ).toEqual([
      { page: "/de/sorting/embed/", link: `${site}/de/sorting/`, problem: "not-original" },
      { page: "/es/sorting/embed/", link: `${site}/es/sorting/`, problem: "not-original" },
    ]);
  });

  fsTest("reports a page its own language links leave out", async ({ tmpDir }) => {
    expect(
      await checkSite(tmpDir, {
        "en/sorting/index.html": languages("en"),
        "es/sorting/index.html": languages("en"),
      }),
    ).toEqual([{ page: "/es/sorting/", link: "/es/sorting/", problem: "omits-itself" }]);
  });

  fsTest("reports a language link that isn't returned", async ({ tmpDir }) => {
    expect(
      await checkSite(tmpDir, {
        "en/sorting/index.html": languages("en", "de"),
        "de/sorting/index.html": languages("de"),
      }),
    ).toEqual([{ page: "/en/sorting/", link: `${site}/de/sorting/`, problem: "one-way" }]);
  });

  fsTest("reports addresses missing from the build, on this site only", async ({ tmpDir }) => {
    expect(
      await checkSite(tmpDir, {
        "en/sorting/index.html": canonical("/gone/") + languages("en", "fr"),
        "post/index.html": '<link rel="canonical" href="https://example.org/post/">',
      }),
    ).toEqual([
      { page: "/en/sorting/", link: `${site}/gone/`, problem: "missing" },
      { page: "/en/sorting/", link: `${site}/fr/sorting/`, problem: "missing" },
    ]);
  });

  fsTest("skips pages that search engines don't list", async ({ tmpDir }) => {
    const noindex = '<meta name="robots" content="noindex">';
    expect(
      await checkSite(tmpDir, {
        "404.html": canonical("/404/"),
        "de/404.html": canonical("/de/404/"),
        "en/sorting/index.html": languages("en"),
        "es/sorting/index.html": noindex + canonical("/gone/") + languages("en"),
      }),
    ).toEqual([]);
  });

  fsTest("strips the base, and leaves the rest of the origin alone", async ({ tmpDir }) => {
    expect(
      await checkSite(
        tmpDir,
        {
          "about/index.html": canonical("/docs/about/"),
          "team/index.html": canonical("/docs/gone/"),
          "index.html": canonical("/another-site/"),
        },
        { base: "/docs/" },
      ),
    ).toEqual([{ page: "/team/", link: `${site}/docs/gone/`, problem: "missing" }]);
  });
});
