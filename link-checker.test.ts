import { describe, expect, test } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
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
  checkPageLinks(html, page, DIST, { base: "", ...options });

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
