import type { AstroIntegration } from "astro";
import * as astromotion from "astromotion";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import universityTheme from "./index.js";
import { fsTest, hookParams, runBuildHooks } from "./test-utils.js";

describe("universityTheme integration", () => {
  test("astro:config:setup registers astro-icon and mdx", async () => {
    const integration = universityTheme();

    const addedIntegrations: string[] = [];
    const fakeUpdateConfig = (cfg: { integrations?: { name: string }[] }) => {
      for (const i of cfg.integrations ?? []) addedIntegrations.push(i.name);
    };

    const setup = integration.hooks["astro:config:setup"];
    if (!setup) throw new Error("astro:config:setup hook missing");

    await setup(
      hookParams(
        {
          updateConfig: fakeUpdateConfig,
          config: {
            integrations: [],
            root: new URL("file:///tmp/"),
            srcDir: new URL("file:///tmp/src/"),
            site: "https://example.com",
            fonts: [],
          },
          injectRoute: () => {},
          logger: { info: () => {}, warn: () => {}, error: () => {} },
        },
        "astro:config:setup",
      ),
    );

    expect(addedIntegrations).toContain("astro-icon");
    expect(addedIntegrations).toContain("@astrojs/mdx");
    expect(addedIntegrations).not.toContain("@astrojs/svelte");
  });
});

function run(options: Parameters<typeof universityTheme>[0], preRegistered: string[] = []) {
  const integration = universityTheme(options);
  const added: string[] = [];
  const warnings: string[] = [];
  const infos: string[] = [];
  const setup = integration.hooks["astro:config:setup"];
  if (!setup) throw new Error("astro:config:setup hook missing");
  const done = setup(
    hookParams(
      {
        updateConfig: (cfg: { integrations?: { name: string }[] }) => {
          for (const i of cfg.integrations ?? []) added.push(i.name);
        },
        config: {
          integrations: preRegistered.map((name) => ({ name })),
          root: new URL("file:///tmp/"),
          srcDir: new URL("file:///tmp/src/"),
          site: "https://example.com",
          base: "/",
          fonts: [],
        },
        injectRoute: () => {},
        injectScript: () => {},
        logger: {
          info: (m: string) => infos.push(m),
          warn: (m: string) => warnings.push(m),
          error: () => {},
        },
      },
      "astro:config:setup",
    ),
  );
  return { added, warnings, infos, done };
}
describe("decks option", () => {
  test("decks: { astromotion } registers astromotion", async () => {
    const { added, warnings, done } = run({ decks: { astromotion } });
    await done;
    expect(added).toContain("astromotion");
    expect(warnings).toEqual([]);
  });

  test("a site that registers astromotion itself keeps its registration", async () => {
    const { added, warnings, infos, done } = run({ decks: { astromotion } }, ["astromotion"]);
    await done;
    expect(added).not.toContain("astromotion");
    expect(warnings).toEqual([]);
    expect(infos.some((m) => m.includes("registered by the site"))).toBe(true);
  });

  test("decks: true throws, naming the object form", () => {
    // @ts-expect-error -- the boolean form is gone; a JS caller can still pass it
    expect(() => universityTheme({ decks: true })).toThrow(/`decks` takes `\{ astromotion \}`/);
  });

  test("astromotion is not registered by default", async () => {
    const { added, done } = run({});
    await done;
    expect(added).not.toContain("astromotion");
  });
});

/** An integration whose build:done writes `file` into dist, as an
 *  integration that emits extra build output does. */
function writer(file: string): AstroIntegration {
  return {
    name: `writer:${file}`,
    hooks: {
      "astro:build:done": ({ dir }) => writeFileSync(new URL(file, dir), "written"),
    },
  };
}

/** Run the theme's build hooks over a dist holding `files`, its HTML ones as
 *  pages, with only the checks named in `options` on. */
async function build(
  dir: string,
  files: Record<string, string>,
  options: Parameters<typeof universityTheme>[0],
  config: object,
) {
  for (const [file, html] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), html);
  }
  const root = pathToFileURL(`${dir}/`);
  await runBuildHooks(
    [
      universityTheme({
        search: false,
        checkLinks: false,
        checkA11y: false,
        checkTokens: false,
        ...options,
      }),
    ],
    { root, srcDir: new URL("src/", root), base: "/", ...config },
    root,
    Object.keys(files)
      .filter((file) => file.endsWith(".html"))
      .map((file) => ({ pathname: file.replace(/index\.html$/, "") })),
  );
}

function sitemapOf(dir: string): string | undefined {
  const file = join(dir, "sitemap.xml");
  return existsSync(file) ? readFileSync(file, "utf-8") : undefined;
}

describe("post-build checks", () => {
  fsTest(
    "see what integrations after the theme write, however they were added",
    async ({ tmpDir }) => {
      writeFileSync(
        join(tmpDir, "index.html"),
        '<html><body><a href="/listed.txt">a</a><a href="/appended.txt">b</a></body></html>',
      );
      const appender: AstroIntegration = {
        name: "appender",
        hooks: {
          "astro:config:setup": ({ updateConfig }) => {
            updateConfig({ integrations: [writer("appended.txt")] });
          },
        },
      };
      const theme = universityTheme({ search: false, checkA11y: false, checkTokens: false });

      const list = await runBuildHooks(
        [theme, writer("listed.txt"), appender],
        { root: pathToFileURL(`${tmpDir}/`), srcDir: pathToFileURL(`${tmpDir}/src/`), base: "/" },
        pathToFileURL(`${tmpDir}/`),
      );

      expect(list.at(-1)?.name).toBe("astro-theme-university:post-build");
    },
  );

  fsTest("moves each language's 404 page to where Cloudflare looks", async ({ tmpDir }) => {
    await build(
      tmpDir,
      {
        "404.html": "root",
        "en/404/index.html": "en",
        "de/404/index.html": "de",
        "rooms/404/index.html": "a page about room 404",
      },
      {},
      { i18n: { locales: ["en", { path: "de", codes: ["de", "de-AT"] }, "fr"] } },
    );

    const built = (file: string) => existsSync(join(tmpDir, file));
    expect(built("en/404.html") && built("de/404.html")).toBe(true);
    expect(built("en/404/index.html") || built("de/404/index.html")).toBe(false);
    expect(built("rooms/404/index.html")).toBe(true);
  });

  describe("sitemap", () => {
    const site = "https://example.edu";

    fsTest("is written for a static site with an address", async ({ tmpDir }) => {
      await build(tmpDir, { "about/index.html": "" }, {}, { site });
      expect(sitemapOf(tmpDir)).toContain(`<loc>${site}/about/</loc>`);
    });

    fsTest("is skipped when there's no address to list pages at", async ({ tmpDir }) => {
      await build(tmpDir, { "about/index.html": "" }, {}, {});
      expect(sitemapOf(tmpDir)).toBeUndefined();
    });

    fsTest("is left to a server-rendered site", async ({ tmpDir }) => {
      await build(tmpDir, { "about/index.html": "" }, {}, { site, output: "server" });
      expect(sitemapOf(tmpDir)).toBeUndefined();
    });

    fsTest("can be turned off", async ({ tmpDir }) => {
      await build(tmpDir, { "about/index.html": "" }, { sitemap: false }, { site });
      expect(sitemapOf(tmpDir)).toBeUndefined();
    });

    fsTest("doesn't replace the site's own", async ({ tmpDir }) => {
      await build(tmpDir, { "about/index.html": "", "sitemap.xml": "the site's" }, {}, { site });
      expect(sitemapOf(tmpDir)).toBe("the site's");
    });
  });

  fsTest("checkLinks fails the build on a second canonical link", async ({ tmpDir }) => {
    const site = "https://example.edu";
    const canonicals = ["/es/", "/en/"].map((p) => `<link rel="canonical" href="${site}${p}">`);
    await expect(
      build(
        tmpDir,
        { "en/index.html": "", "es/index.html": `<head>${canonicals.join("")}</head>` },
        { checkLinks: true },
        { site },
      ),
    ).rejects.toThrow("/es/: https://example.edu/en/ is a second canonical link");
  });
});
