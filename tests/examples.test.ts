import { execSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, test } from "vitest";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const EXAMPLES_DIR = join(REPO_ROOT, "examples");

// The theme package lives at the repo root.
const WORKSPACE_PACKAGES = ["astro-theme-university"];

const EXAMPLE_NAMES = ["base"];

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function rewriteWorkspaceDependencies(packageJsonPath: string) {
  const pkg = JSON.parse(readFileSync(packageJsonPath, "utf-8"));
  for (const name of WORKSPACE_PACKAGES) {
    if (pkg.dependencies?.[name]) {
      pkg.dependencies[name] = `file:${REPO_ROOT}`;
    }
  }
  writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + "\n");
}

function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env = { ...process.env, CI: "true", ...extra };
  // Vitest/Vite inject BASE_URL, MODE, DEV, PROD, SSR into process.env.
  // These leak into child builds via execSync and override the child
  // Vite instance's own config. Strip them so each child build derives
  // its own values from its own astro.config.
  for (const key of Object.keys(env)) {
    if (
      key.startsWith("VITEST") ||
      key.startsWith("NODE_V8") ||
      key === "BASE_URL" ||
      key === "MODE" ||
      key === "DEV" ||
      key === "PROD" ||
      key === "SSR"
    ) {
      delete env[key];
    }
  }
  return env;
}

function run(command: string, cwd: string, env: Record<string, string> = {}) {
  return execSync(`${command} 2>&1`, {
    cwd,
    stdio: "pipe",
    timeout: 120_000,
    env: cleanEnv(env),
  }).toString();
}

function collectHtmlFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf-8" })
    .filter((entry) => entry.endsWith(".html"))
    .map((entry) => join(dir, entry));
}

function findUnprefixedInternalLinks(distDir: string, base: string): string[] {
  const violations: string[] = [];
  const cleanBase = base.replace(/\/$/, "");
  for (const file of collectHtmlFiles(distDir)) {
    const rel = file.replace(distDir, "");
    // Skip deck slide pages — astromotion owns those routes and its
    // HTML template is outside the theme's control.
    if (/\/decks\/[^/]+\/index\.html$/.test(rel)) continue;

    const html = readFileSync(file, "utf-8");
    const hrefPattern = /href="(\/[^"]*?)"/g;
    let match;
    while ((match = hrefPattern.exec(html)) !== null) {
      const href = match[1];
      if (href.startsWith("//")) continue;
      if (href.startsWith(cleanBase + "/") || href === cleanBase) continue;
      violations.push(`${rel}: href="${href}"`);
    }
  }
  return violations;
}

/**
 * Give a copied example two pages that link to files other integrations write
 * in their own `astro:build:done`: one from an integration the site lists
 * after the theme, and one deck asset astromotion (registered by the theme
 * through `decks`) copies into dist. The theme's link check has to run after
 * both, whatever the integration order.
 */
function addLateBuildOutput(dir: string) {
  const configPath = join(dir, "astro.config.ts");
  const config = readFileSync(configPath, "utf-8");
  const lateIntegration = `    {
      name: "late-writer",
      hooks: {
        "astro:build:done": ({ dir }) => {
          writeFileSync(new URL("late.txt", dir), "written after the theme\\n");
        },
      },
    },
  ],
});
`;
  expect(config.endsWith("  ],\n});\n")).toBe(true);
  writeFileSync(
    configPath,
    `import { writeFileSync } from "node:fs";\n${config.replace(/ {2}\],\n\}\);\n$/, lateIntegration)}`,
  );

  const indexPath = join(dir, "src", "pages", "index.mdx");
  writeFileSync(
    indexPath,
    readFileSync(indexPath, "utf-8") + "\n[A file written after the theme](/late.txt)\n",
  );

  mkdirSync(join(dir, "src", "decks", "assets"), { recursive: true });
  writeFileSync(
    join(dir, "src", "decks", "assets", "marker.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>\n',
  );
  const deckPath = join(dir, "src", "decks", "example.deck.mdx");
  writeFileSync(
    deckPath,
    readFileSync(deckPath, "utf-8") +
      '\n---\n\n# Deck asset\n\n<img src="/src/decks/assets/marker.svg" alt="A black square" />\n',
  );
}

/** Give a copied example a page that `searchable={false}` keeps out of the
 *  site search, as pages 2+ of a paginated listing are. */
function addUnsearchablePage(dir: string) {
  writeFileSync(
    join(dir, "src", "pages", "older-posts.astro"),
    `---
import BaseLayout from "astro-theme-university/layouts/BaseLayout.astro";
import { siteConfig } from "../site-config";
---

<BaseLayout title="Older posts" {...siteConfig} searchable={false}>
  <h1>Older posts</h1>
  <p>Page two of a listing.</p>
</BaseLayout>
`,
  );
}

/** The URL of every page in a build's Pagefind index. */
function pagefindUrls(distDir: string): string[] {
  const fragmentDir = join(distDir, "pagefind", "fragment");
  return readdirSync(fragmentDir).map((file) => {
    const fragment = gunzipSync(readFileSync(join(fragmentDir, file))).toString("utf-8");
    return JSON.parse(fragment.replace(/^pagefind_dcd/, "")).url;
  });
}

describe("example builds", () => {
  for (const name of EXAMPLE_NAMES) {
    test(`${name} example builds successfully`, { timeout: 120_000 }, () => {
      const exampleDir = join(EXAMPLES_DIR, name);
      const tempDir = mkdtempSync(join(tmpdir(), `example-${name}-`));
      tempDirs.push(tempDir);

      cpSync(exampleDir, tempDir, { recursive: true });

      rewriteWorkspaceDependencies(join(tempDir, "package.json"));
      addLateBuildOutput(tempDir);
      addUnsearchablePage(tempDir);

      run("pnpm install --no-frozen-lockfile", tempDir);
      const buildOutput = run("pnpm build", tempDir);

      expect(buildOutput).not.toContain('Failed to load icons from "src/icons"');

      expect(existsSync(join(tempDir, "dist"))).toBe(true);
      // search is on by default: the theme indexes the build through pagefind.
      expect(existsSync(join(tempDir, "dist", "pagefind", "pagefind.js"))).toBe(true);

      // Site-registered fonts (Lora, from this example's astro.config) must
      // be emitted alongside the theme pair, and both entries of the
      // example's preloadFonts list must yield font preload links.
      const indexHtml = readFileSync(join(tempDir, "dist", "index.html"), "utf-8");
      expect(indexHtml).toContain("Lora");
      const fontPreloads = indexHtml.match(/as="font"/g) ?? [];
      expect(fontPreloads.length).toBeGreaterThanOrEqual(2);

      // The site config's socialImage is the home page's card, encoded to JPEG.
      expect(indexHtml).toMatch(/<meta property="og:image" content="\/_astro\/hero[^"]*\.jpeg">/);
      expect(indexHtml).toContain(
        '<meta property="og:image:alt" content="Looking up a moss-covered tree',
      );

      // The home page's hero is a raster source, and stays on the optimised
      // path the SVG branch above sits beside: converted to the configured
      // format, with a srcset to pick from.
      const rasterHero = indexHtml.match(/<img[^>]*class="at-hero-image"[^>]*>/)?.[0] ?? "";
      expect(rasterHero).toMatch(/src="[^"]*\.(webp|avif)"/);
      expect(rasterHero).toMatch(/srcset="[^"]*\dw/);

      // The about page's hero is an SVG. Astro cannot rasterise one into the
      // theme's `imageFormat` without `image.dangerouslyProcessSVG`, so the
      // components pass a vector source through untouched instead — get that
      // wrong and this build fails outright rather than producing a bad image.
      const aboutHtml = readFileSync(join(tempDir, "dist", "about", "index.html"), "utf-8");
      const heroSrc = aboutHtml.match(/<img[^>]*class="at-hero-image"[^>]*>/)?.[0] ?? "";
      expect(heroSrc).toMatch(/src="[^"]*hero-vector[^"]*\.svg"/);
      expect(heroSrc).not.toMatch(/\.(webp|avif|png|jpe?g)"/);
      // No srcset either: vector art scales losslessly, and Astro takes every
      // width it's given literally, emitting a byte-identical copy of the
      // source for each one (this hero used to ship seven). Two files is what
      // asking for no sizing costs — the passthrough plus the untransformed
      // original Astro emits alongside it. If that ever drops to one, Astro
      // stopped emitting the original and this number should follow.
      expect(heroSrc).not.toContain("srcset");
      const emitted = readdirSync(join(tempDir, "dist", "_astro")).filter((f) =>
        f.startsWith("hero-vector"),
      );
      expect(emitted).toHaveLength(2);

      // Shiki's markdown grammar highlights frontmatter through a lazily
      // embedded YAML grammar, which Astro never loads unless something asks
      // for it. The getting-started page's ```markdown fence is the only
      // frontmatter in this example, so a key tokenised on its own means the
      // theme's YAML preload is in place; without it the whole line is one span.
      const gettingStartedHtml = readFileSync(
        join(tempDir, "dist", "getting-started", "index.html"),
        "utf-8",
      );
      expect(gettingStartedHtml).toMatch(/<span[^>]*>title<\/span>/);

      // The example ships a deck (decks: true, src/decks/example.deck.mdx) so
      // this build exercises deck.css — the only page in this suite that does.
      // checkTokens scans all built CSS for the theme's own vocabulary
      // (definitions and references in styles/, components/, layouts/,
      // pages/), and deck.css's opt-in hooks (e.g. --at-deck-hero-scrim,
      // --at-deck-impact-bg-image) are references with no definition
      // anywhere: drop them from that vocabulary and this build fails.
      expect(existsSync(join(tempDir, "dist", "decks", "example", "index.html"))).toBe(true);

      // searchable={false} drops the page from the site search and nothing else.
      const searchIndex = pagefindUrls(join(tempDir, "dist"));
      expect(searchIndex).toContain("/about/");
      expect(searchIndex).not.toContain("/older-posts/");
      const olderPosts = readFileSync(join(tempDir, "dist", "older-posts", "index.html"), "utf-8");
      expect(olderPosts).not.toContain('name="robots"');

      // The build passed the link check with links to both late files.
      expect(existsSync(join(tempDir, "dist", "late.txt"))).toBe(true);
      expect(existsSync(join(tempDir, "dist", "src", "decks", "assets", "marker.svg"))).toBe(true);
    });
  }
});

describe("base-path builds", () => {
  const BASE_PATH = "/test-base";

  for (const name of EXAMPLE_NAMES) {
    test(
      `${name} example has no un-prefixed internal links under base path`,
      { timeout: 120_000 },
      () => {
        const exampleDir = join(EXAMPLES_DIR, name);
        const tempDir = mkdtempSync(join(tmpdir(), `example-${name}-base-`));
        tempDirs.push(tempDir);

        cpSync(exampleDir, tempDir, { recursive: true });
        rewriteWorkspaceDependencies(join(tempDir, "package.json"));

        run("pnpm install --no-frozen-lockfile", tempDir);

        run("pnpm build", tempDir, {
          SITE_URL: "https://example.com",
          BASE_PATH,
        });

        const distDir = join(tempDir, "dist");
        expect(existsSync(distDir)).toBe(true);

        // The example's CITATION.cff reaches both audiences: JSON-LD naming
        // the page at its deployed URL, and a source footer on its markdown twin.
        const aboutHtml = readFileSync(join(distDir, "about", "index.html"), "utf-8");
        const ld = JSON.parse(
          aboutHtml.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1] ?? "{}",
        );
        expect(ld.url).toBe(`https://example.com${BASE_PATH}/about/`);
        // The site-wide card resolves to an absolute URL under the base.
        expect(aboutHtml).toMatch(
          new RegExp(
            `<meta property="og:image" content="https://example\\.com${BASE_PATH}/_astro/hero[^"]*\\.jpeg">`,
          ),
        );
        expect(ld.isPartOf.author[0].name).toBe("Alex Example");
        const twin = readFileSync(join(distDir, "about", "index.html.md"), "utf-8");
        expect(twin).toContain(`Source: <https://example.com${BASE_PATH}/about/>`);
        expect(readFileSync(join(distDir, "llms.txt"), "utf-8")).toContain("## Citing this site");

        // The sitemap lists pages and decks at their deployed URLs.
        const sitemap = readFileSync(join(distDir, "sitemap.xml"), "utf-8");
        expect(sitemap).toContain(`<loc>https://example.com${BASE_PATH}/about/</loc>`);
        expect(sitemap).toContain(`<loc>https://example.com${BASE_PATH}/decks/example/</loc>`);

        const violations = findUnprefixedInternalLinks(distDir, BASE_PATH);
        expect(violations, `Found un-prefixed internal links:\n${violations.join("\n")}`).toEqual(
          [],
        );
      },
    );
  }
});
