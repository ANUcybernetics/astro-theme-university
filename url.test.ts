import { describe, expect, test } from "vitest";
import { absoluteUrl, cardTitleTransitionName, isCurrentLink, withBase } from "./url.js";

describe("withBase", () => {
  test("prefixes internal absolute paths", () => {
    expect(withBase("/labs/", "/courses/comp4020")).toBe("/courses/comp4020/labs/");
  });

  test("handles base with trailing slash", () => {
    expect(withBase("/labs/", "/courses/comp4020/")).toBe("/courses/comp4020/labs/");
  });

  test("returns path unchanged when base is /", () => {
    expect(withBase("/labs/", "/")).toBe("/labs/");
  });

  test("returns path unchanged when base is empty", () => {
    expect(withBase("/labs/", "")).toBe("/labs/");
  });

  test("passes through external URLs", () => {
    expect(withBase("https://example.com", "/base")).toBe("https://example.com");
  });

  test("passes through protocol-relative URLs", () => {
    expect(withBase("//example.com/path", "/base")).toBe("//example.com/path");
  });

  test("passes through mailto links", () => {
    expect(withBase("mailto:test@example.com", "/base")).toBe("mailto:test@example.com");
  });

  test("passes through hash links", () => {
    expect(withBase("#section", "/base")).toBe("#section");
  });

  test("passes through empty string", () => {
    expect(withBase("", "/base")).toBe("");
  });

  test("avoids double-prefixing when href already includes base", () => {
    expect(withBase("/courses/comp4020/labs/", "/courses/comp4020")).toBe(
      "/courses/comp4020/labs/",
    );
  });

  test("avoids double-prefixing when href equals base", () => {
    expect(withBase("/courses/comp4020", "/courses/comp4020")).toBe("/courses/comp4020");
  });

  test("handles root path with base", () => {
    expect(withBase("/", "/courses/comp4020")).toBe("/courses/comp4020/");
  });

  test("handles single-segment base", () => {
    expect(withBase("/about/", "/docs")).toBe("/docs/about/");
  });
});

describe("isCurrentLink", () => {
  test("the home link matches only the site root", () => {
    expect(isCurrentLink("/", "/", "/")).toBe(true);
    expect(isCurrentLink("/about/", "/", "/")).toBe(false);
  });

  test("the home link matches only the root under a base path", () => {
    expect(isCurrentLink("/site/", "/", "/site/")).toBe(true);
    expect(isCurrentLink("/site", "/", "/site/")).toBe(true);
    expect(isCurrentLink("/site/blog/", "/", "/site/")).toBe(false);
  });

  test("a section link matches its page and the pages below it", () => {
    expect(isCurrentLink("/blog/", "/blog/", "/")).toBe(true);
    expect(isCurrentLink("/blog", "/blog/", "/")).toBe(true);
    expect(isCurrentLink("/blog/first-post/", "/blog", "/")).toBe(true);
    expect(isCurrentLink("/site/blog/first-post/", "/blog/", "/site/")).toBe(true);
  });

  test("a section link does not match a sibling sharing its prefix", () => {
    expect(isCurrentLink("/blogroll/", "/blog", "/")).toBe(false);
    expect(isCurrentLink("/site/blogroll/", "/blog/", "/site/")).toBe(false);
  });

  test("external links never match", () => {
    expect(isCurrentLink("/", "https://example.com/", "/")).toBe(false);
  });
});

describe("absoluteUrl", () => {
  const site = new URL("https://example.edu");

  test("puts a path on the site's origin", () => {
    expect(absoluteUrl("/en/about/", site)).toBe("https://example.edu/en/about/");
  });

  test("keeps a full URL, with or without a site", () => {
    expect(absoluteUrl("https://example.org/x/", site)).toBe("https://example.org/x/");
    expect(absoluteUrl("https://example.org/x/", undefined)).toBe("https://example.org/x/");
  });

  test("has no URL for a path when the site declares no origin", () => {
    expect(absoluteUrl("/en/about/", undefined)).toBeUndefined();
  });
});

describe("cardTitleTransitionName", () => {
  test("names a path by its segments", () => {
    expect(cardTitleTransitionName("/site/topics/week-1/")).toBe("card-title-site-topics-week-1");
    expect(cardTitleTransitionName("/")).toBe("card-title-");
  });

  test("replaces characters a CSS identifier can't hold", () => {
    expect(cardTitleTransitionName("/notes/v1.2/a%20b")).toBe("card-title-notes-v1-2-a-20b");
  });
});
