import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, test } from "vitest";
import Nav from "./Nav.astro";

async function createContainer() {
  return AstroContainer.create();
}

describe("Nav", () => {
  test("renders a text wordmark when no logo prop is passed", async () => {
    const container = await createContainer();
    const html = await container.renderToString(Nav, {
      props: { name: "Test" },
    });
    expect(html).toMatch(/<span class="at-nav-wordmark">Test<\/span>/);
    expect(html).not.toContain("at-nav-logo");
  });

  test("uses custom logo / logoDark when provided", async () => {
    const container = await createContainer();
    const html = await container.renderToString(Nav, {
      props: {
        name: "Test",
        logo: { src: "/light.svg", width: 100, height: 30, format: "svg" },
        logoDark: { src: "/dark.svg", width: 100, height: 30, format: "svg" },
      },
    });
    expect(html).toContain('src="/light.svg"');
    expect(html).toContain('src="/dark.svg"');
    expect(html).toContain("at-nav-logo--has-dark");
    expect(html).not.toContain("at-nav-wordmark");
  });

  test("renders a single logo without dark-variant classes when only logo is provided", async () => {
    const container = await createContainer();
    const html = await container.renderToString(Nav, {
      props: {
        name: "Test",
        logo: { src: "/light.svg", width: 100, height: 30, format: "svg" },
      },
    });
    expect(html).toContain('src="/light.svg"');
    expect(html).not.toContain("at-nav-logo--has-dark");
    expect(html).not.toContain("at-nav-logo--dark");
  });

  test("translates its labels and links the logo to homeHref", async () => {
    const container = await createContainer();
    const html = await container.renderToString(Nav, {
      props: {
        name: "Test",
        links: [{ text: "Themen", href: "/de/topics/" }],
        homeHref: "/de/",
        labels: { mainNav: "Hauptmenü", menu: "Menü", searchPlaceholder: "Suchen..." },
      },
    });
    expect(html).toContain('aria-label="Hauptmenü"');
    expect(html).toContain('aria-label="Menü"');
    expect(html).toContain('placeholder="Suchen..."');
    expect(html).toMatch(/href="\/de\/" class="at-nav-brand"/);
    // labels it wasn't given stay English
    expect(html).toContain('aria-label="Search results"');
  });

  test("marks the current section and leaves the links reachable without script", async () => {
    const container = await createContainer();
    const html = await container.renderToString(Nav, {
      props: {
        name: "Test",
        links: [
          { text: "Home", href: "/" },
          { text: "Blog", href: "/blog/" },
          { text: "Blogroll", href: "/blogroll/" },
        ],
      },
      request: new Request("https://example.com/blog/first-post/"),
    });
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/href="\/blog\/" aria-current="page"/);
    expect(html).not.toMatch(/\binert\b/);
  });
});
