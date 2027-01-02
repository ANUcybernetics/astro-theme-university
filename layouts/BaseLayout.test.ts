import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { parseHTML } from "linkedom";
import { describe, expect, test } from "vitest";
import BaseLayout from "./BaseLayout.astro";

async function createContainer() {
  return AstroContainer.create();
}

/** The search engine links of the page at `path`, as [rel or language, URL]. */
async function searchLinks(path: string, props: Record<string, unknown>) {
  const container = await AstroContainer.create({
    astroConfig: { site: "https://example.edu" },
  });
  const html = await container.renderToString(BaseLayout, {
    props: { title: "Test", ...props },
    request: new Request(`https://example.edu${path}`),
  });
  const { document } = parseHTML(html);
  return Array.from(
    document.querySelectorAll(
      'head link[rel="canonical"], head link[hreflang], head meta[property="og:url"]',
    ),
    (el) => [
      el.getAttribute("hreflang") ?? el.getAttribute("rel") ?? el.getAttribute("property"),
      el.getAttribute("href") ?? el.getAttribute("content"),
    ],
  );
}

describe("BaseLayout", () => {
  test("emits no favicon link when no favicon prop is passed", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test" },
    });
    expect(html).not.toMatch(/<link rel="icon"/);
  });

  test("uses custom favicon when favicon prop is passed", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: {
        title: "Test",
        favicon: {
          src: "/custom-favicon.svg",
          width: 32,
          height: 32,
          format: "svg",
        },
      },
    });
    expect(html).toContain('href="/custom-favicon.svg"');
  });

  test("emits no llms.txt alternate link when llmsTxt generation is off", async () => {
    // The test stub sets llmsTxtHref to null (see vitest.config.ts), matching
    // an llmsTxt: false setup.
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test" },
    });
    expect(html).not.toMatch(/rel="alternate"[^>]*llms\.txt/);
  });

  test("renders the auto-detect script when colorScheme is 'auto'", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", colorScheme: "auto" },
    });
    expect(html).toContain('localStorage.getItem("at-theme")');
  });

  test("forces data-theme=dark and skips toggle script when colorScheme is 'dark'", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", colorScheme: "dark" },
    });
    expect(html).toMatch(/<html[^>]*data-theme="dark"/);
    expect(html).not.toContain('localStorage.getItem("at-theme")');
  });

  test("forces data-theme=light and skips toggle script when colorScheme is 'light'", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", colorScheme: "light" },
    });
    expect(html).toMatch(/<html[^>]*data-theme="light"/);
    expect(html).not.toContain('localStorage.getItem("at-theme")');
  });

  test("forwards acknowledgement to Footer", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: {
        title: "Test",
        acknowledgement: { text: "Forwarded acknowledgement text." },
      },
    });
    expect(html).toContain("Forwarded acknowledgement text.");
  });

  test("emits no robots meta or pagefind ignore by default", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test" },
    });
    expect(html).not.toMatch(/<meta name="robots"/);
    expect(html).not.toContain("data-pagefind-ignore");
  });

  test("unlisted pages get a noindex robots meta and a pagefind-ignored body", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", unlisted: true },
    });
    expect(html).toMatch(/<meta name="robots" content="noindex"/);
    expect(html).toMatch(/<body[^>]*data-pagefind-ignore="all"/);
  });

  test("searchable={false} leaves the page out of search without a noindex", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", searchable: false },
    });
    expect(html).not.toMatch(/<meta name="robots"/);
    expect(html).toMatch(/<body[^>]*data-pagefind-ignore="all"/);
  });

  test("renders content passed to the head slot inside <head>", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test" },
      slots: { head: '<meta name="custom-head-marker" content="x" />' },
    });
    expect(html).toMatch(/<head>[\s\S]*custom-head-marker[\s\S]*<\/head>/);
  });

  test("renders body-start before the skip link and body-end after the footer", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test" },
      slots: {
        "body-start": '<div id="body-start-marker"></div>',
        "body-end": '<div id="body-end-marker"></div>',
      },
    });
    expect(html).toMatch(/<body[^>]*>\s*<div id="body-start-marker">[\s\S]*Skip to main content/);
    expect(html).toMatch(/<\/footer>[\s\S]*<div id="body-end-marker"><\/div>\s*<\/body>/);
  });

  test("emits description and Open Graph meta by default", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", description: "About the page" },
    });
    expect(html).toContain('<meta name="description" content="About the page"');
    expect(html).toContain('property="og:title"');
  });

  test("seoMeta={false} leaves description and Open Graph meta to the host", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: { title: "Test", description: "About the page", seoMeta: false },
    });
    expect(html).toContain("<title>Test</title>");
    expect(html).not.toContain('name="description"');
    expect(html).not.toContain("og:");
  });

  describe("canonical and language links", () => {
    const alternates = [
      { hreflang: "en", href: "/en/sorting/" },
      { hreflang: "de", href: "/de/sorting/" },
      { hreflang: "x-default", href: "/en/sorting/" },
    ];

    test("a page is its own original, in each language it has", async () => {
      expect(await searchLinks("/de/sorting/", { alternates })).toEqual([
        ["canonical", "https://example.edu/de/sorting/"],
        ["og:url", "https://example.edu/de/sorting/"],
        ["en", "https://example.edu/en/sorting/"],
        ["de", "https://example.edu/de/sorting/"],
        ["x-default", "https://example.edu/en/sorting/"],
      ]);
    });

    test("a copy names the original, once, and has no language links", async () => {
      expect(await searchLinks("/es/sorting/", { canonical: "/en/sorting/", alternates })).toEqual([
        ["canonical", "https://example.edu/en/sorting/"],
        ["og:url", "https://example.edu/en/sorting/"],
      ]);
    });

    test("a canonical that is the page itself leaves it an original", async () => {
      const links = await searchLinks("/en/sorting/", { canonical: "/en/sorting/", alternates });
      expect(links.map(([kind]) => kind)).toEqual(["canonical", "og:url", "en", "de", "x-default"]);
    });

    test("the original can be on another site", async () => {
      const [canonical] = await searchLinks("/post/", { canonical: "https://example.org/post/" });
      expect(canonical).toEqual(["canonical", "https://example.org/post/"]);
    });

    test("an unlisted page has no language links", async () => {
      const links = await searchLinks("/es/sorting/", { unlisted: true, alternates });
      expect(links.map(([kind]) => kind)).toEqual(["canonical", "og:url"]);
    });

    test("seoMeta={false} leaves them all to the host", async () => {
      expect(await searchLinks("/de/sorting/", { seoMeta: false, alternates })).toEqual([]);
    });
  });

  test("an http(s) heroImage string renders a hero with that URL", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: {
        title: "Test",
        heroTitle: "Remote Hero",
        heroImage: "https://img.example.com/heroes/page.avif",
        heroImageAlt: "",
      },
    });
    expect(html).toContain('src="https://img.example.com/heroes/page.avif"');
    expect(html).toContain('class="at-hero-image"');
    // A bare URL carries no ladder, so no srcset — and no NaN/undefined
    // artefacts from the metadata sizing math it must not enter.
    expect(html).not.toContain("srcset=");
    expect(html).not.toContain("NaN");
  });

  test("an unresolvable heroImage string drops the hero rather than rendering it broken", async () => {
    const container = await createContainer();
    const html = await container.renderToString(BaseLayout, {
      props: {
        title: "Test",
        heroTitle: "Missing Hero",
        heroImage: "/src/assets/does-not-exist.avif",
        heroImageAlt: "",
      },
    });
    expect(html).not.toContain("at-hero-image");
  });
});
