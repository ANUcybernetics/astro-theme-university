import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, test } from "vitest";
import type { SiteConfig } from "../types.js";
import MdxPageLayout from "./MdxPageLayout.astro";

const siteConfig: SiteConfig = {
  name: "Example University",
  socialImage: { src: "https://cdn.example.org/site-card.jpg", width: 1200, height: 630 },
  socialImageAlt: "The site's card",
};

const render = (frontmatter: Record<string, unknown>) =>
  AstroContainer.create().then((c) =>
    c.renderToString(MdxPageLayout, { props: { siteConfig, frontmatter } }),
  );

describe("MdxPageLayout social card", () => {
  test("a page with no card of its own gets the site config's", async () => {
    const html = await render({ title: "About" });
    expect(html).toContain(
      '<meta property="og:image" content="https://cdn.example.org/site-card.jpg">',
    );
    expect(html).toContain('<meta property="og:image:alt" content="The site\'s card">');
  });

  test("a page's own card wins, with its own alt text", async () => {
    const html = await render({
      title: "Annual report",
      socialImage: "https://cdn.example.org/report-card.jpg",
      socialImageAlt: "The report cover",
    });
    expect(html).toContain(
      '<meta property="og:image" content="https://cdn.example.org/report-card.jpg">',
    );
    expect(html).toContain('<meta property="og:image:alt" content="The report cover">');
    expect(html).not.toContain("site-card.jpg");
  });

  test("a page's own card never takes the site card's alt text", async () => {
    const html = await render({
      title: "Annual report",
      socialImage: "https://cdn.example.org/report-card.jpg",
    });
    expect(html).toContain(
      '<meta property="og:image" content="https://cdn.example.org/report-card.jpg">',
    );
    expect(html).not.toContain("og:image:alt");
  });
});
