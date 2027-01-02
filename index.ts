import type { AstroIntegration, ImageOutputFormat } from "astro";
import { fontProviders } from "astro/config";
import type { RehypePlugins, RemarkPlugin, RemarkPlugins } from "@astrojs/markdown-remark";
import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import icon from "astro-icon";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import remarkDirective from "remark-directive";
import remarkSmartypants from "remark-smartypants";
import remarkCustomHeadingId from "remark-custom-heading-id";
import yamlGrammar from "shiki/langs/yaml.mjs";
import { parse as parseYaml } from "yaml";
import remarkCallout from "./remark-callout.js";
import { headingAnchorPlugins } from "./markdown.js";
import remarkDefaultLayout from "./remark-default-layout.js";
import rehypeBaseLinks from "./rehype-base-links.js";
import rehypeTableWrap from "./rehype-table-wrap.js";
import { checkA11y } from "./a11y-checker.js";
import { checkTokens } from "./token-checker.js";
import { checkLinks, type LinkCheckOptions, type LinkProblem } from "./link-checker.js";
import { writeSitemap } from "./sitemap.js";
import { type Citation, parseCitation } from "./citation.js";
import {
  builtPagePath,
  findUnroutedEntries,
  generateLlmsFullTxt,
  generateLlmsTxt,
  type LlmsEntry,
  markdownPath,
  readSiteEntries,
  renderEntryMarkdown,
} from "./llms-txt.js";

export type {
  NavLink,
  SocialLink,
  ContactInfo,
  RemoteImage,
  SiteConfig,
  SidebarItem,
  SidebarSection,
} from "./types.js";
export { defineSiteConfig } from "./types.js";

const themeLight = JSON.parse(
  readFileSync(new URL("./shiki/theme-light.json", import.meta.url), "utf-8"),
);
const themeDark = JSON.parse(
  readFileSync(new URL("./shiki/theme-dark.json", import.meta.url), "utf-8"),
);

const execFileAsync = promisify(execFile);

/** A build error's report lines: the first 30, then a count of the rest. */
function listHead(lines: string[], limit = 30): string {
  const shown = lines.slice(0, limit);
  if (lines.length > limit) shown.push(`  ... and ${lines.length - limit} more`);
  return shown.join("\n");
}
const emptyIconDir = fileURLToPath(new URL("./icons", import.meta.url));
const themeDeckCss = fileURLToPath(new URL("./styles/deck.css", import.meta.url));

/** The parts of the astromotion module the theme uses. The site imports the
 *  module (`import * as astromotion from "astromotion"`) and passes it as
 *  `decks.astromotion`. */
export interface AstromotionModule {
  astromotion: (options: DeckOptions) => AstroIntegration;
  deckRemarkPlugins: RemarkPlugins;
  deckTextEntries: (options?: { root?: string; includeUnlisted?: boolean }) => Promise<LlmsEntry[]>;
}

/** The astromotion options the theme forwards when it registers the deck
 *  integration itself (`decks`). */
export interface DeckOptions {
  /** Deck stylesheet. Defaults to the theme's own `styles/deck.css`; a site
   *  that layers deck CSS of its own points this at a file that imports it. */
  theme?: string;
  /** Inject a route for each deck (default: true). */
  injectRoutes?: boolean;
  /** Route prefix for the injected deck pages (default: "/decks"). */
  routePrefix?: string;
  /** Check the structure of built deck pages after a production build
   *  (default: true). */
  checkStructure?: boolean;
  /** Registered font `cssVariable`s the deck head should emit `@font-face`
   *  and preloads for (default: the theme body font when `fonts` is on). */
  fontVariables?: string[];
  /** Favicon path for deck pages, resolved against `base`. */
  favicon?: string;
  /** Default social-card image for deck pages. */
  ogImage?: string;
  /** Alt text for `ogImage`, emitted as `og:image:alt` and
   *  `twitter:image:alt`. A deck whose frontmatter sets its own `image` takes
   *  only its own `imageAlt`. */
  ogImageAlt?: string;
  /** Path to an `.astro` component, resolved against the project root,
   *  rendered at the end of every deck's `<head>` (e.g. an analytics
   *  snippet). */
  head?: string;
}

export interface ThemeOptions {
  /** Site name displayed in the header and meta tags */
  name?: string;
  /** Default layout for MDX pages without an explicit layout in frontmatter.
   *  Path relative to the project root, e.g. "src/layouts/PageLayout.astro". */
  defaultLayout?: string;
  /** Build a Pagefind search index after build (default: true) */
  search?: boolean;
  /** Write `/sitemap.xml` after build: every page that isn't `unlisted` and
   *  doesn't name another page as its `canonical`. For a static site that sets
   *  `site` in the Astro config (default: true) */
  sitemap?: boolean;
  /** Check for broken internal links, and for canonical and `hreflang` links
   *  that search engines would ignore, after build (default: true) */
  checkLinks?: boolean;
  /** Check for accessibility violations after build (default: true) */
  checkA11y?: boolean;
  /** Fail the build on `var(--at-*)` references to tokens nothing defines
   *  (default: true) */
  checkTokens?: boolean;
  /** Generate /llms.txt, /llms-full.txt and a markdown twin of every indexed
   *  page from content collections and src/pages markdown (default: false).
   *  The object form's `extra` returns markdown placed between the preamble
   *  and the page index, for context the site generates from its own data. */
  llmsTxt?: boolean | { extra?: () => string | undefined | Promise<string | undefined> };
  /** CITATION.cff the site is cited from, relative to the project root
   *  (default: "CITATION.cff"; false turns citation off). When the file
   *  exists, every page's head carries schema.org JSON-LD and a `cite-as`
   *  link, and the llms outputs carry a "Citing this site" block and a
   *  source/licence/cite-as footer on each page. `preferred-citation`
   *  fields win over the top-level ones. */
  citation?: string | false;
  /** Auto-register the @astrojs/mdx integration (default: true) */
  mdx?: boolean;
  /** Auto-register the astro-icon integration so consumers can use <Icon> from
   *  astro-theme-university/components/Icon.astro (default: true) */
  icon?: boolean;
  /** Auto-register the theme fonts (Public Sans + Roboto Mono) via Google (default: true) */
  fonts?: boolean;
  /** cssVariables of registered fonts that BaseLayout should preload — list
   *  fonts that are visible above the fold on most pages. Applies to the theme
   *  fonts and any fonts the site registers via the top-level `fonts` config.
   *  (default: ["--font-public-sans"], the theme body font) */
  preloadFonts?: string[];
  /** Output format for the images the theme's own components render (Card,
   *  Hero). AVIF is roughly half the bytes of WebP for the same quality but
   *  around 8x slower to encode, so it only pays off where the build caches
   *  image transforms between runs. Individual call sites can still override
   *  this with an `imageFormat` prop. An SVG source ignores all of that and is
   *  passed through unrasterised, since Astro can only rasterise one with
   *  `image.dangerouslyProcessSVG` set. (default: "webp") */
  imageFormat?: ImageOutputFormat;
  /** Module specifier(s) of brand CSS to import globally on every page,
   *  e.g. "my-university-brand/brand.css". The theme's own palette declarations
   *  are layered (`@layer at.tokens`), so unlayered brand declarations win
   *  the cascade regardless of load order. */
  brandCss?: string | string[];
  /** Slide decks: `{ astromotion }`, the astromotion module the site imports
   *  (`import * as astromotion from "astromotion"`), plus any astromotion
   *  options to forward (`routePrefix`, a custom `theme`, …). The theme
   *  registers astromotion for `.deck.mdx` files under `src/decks/`, with its
   *  deck stylesheet and body font as defaults and the deck remark plugins
   *  appended to its markdown chain, and lists the decks in the llms outputs.
   *  A site that registers `astromotion()` itself keeps that registration and
   *  owns the remark plugins (`extraRemarkPlugins: deckRemarkPlugins`); it
   *  still passes `decks: { astromotion }` for its decks to reach the llms
   *  outputs. (default: no decks) */
  decks?: DeckOptions & { astromotion: AstromotionModule };
  /** Extra remark plugins to run BEFORE the theme's default list — e.g. a topic
   *  splicer whose output must then flow through the theme's directive plugins
   *  (custom heading ids, callouts). */
  extraRemarkPluginsBefore?: RemarkPlugins;
  /** Extra remark plugins to append to the theme's default list. */
  extraRemarkPlugins?: RemarkPlugins;
  /** Extra rehype plugins to append to the theme's default list. */
  extraRehypePlugins?: RehypePlugins;
}

const LINK_PROBLEMS: Record<LinkProblem, (options: LinkCheckOptions) => string> = {
  missing: () => "has no page or file in the build",
  "outside-base": ({ base }) =>
    `escapes base "${base}" (root-absolute links are always site-internal; use a full URL for same-domain pages outside the base)`,
  "trailing-slash": ({ trailingSlash }) => `breaks trailingSlash: "${trailingSlash}"`,
  "second-canonical": () => "is a second canonical link, and search engines may ignore both",
  "not-original": () =>
    "is a canonical link to a page that isn't an original: it's hidden from search or names another page",
  "omits-itself": () =>
    "is missing from its own language links (a page that repeats another's text takes `canonical` instead, and one that only says it isn't translated takes `unlisted`)",
  "one-way": () =>
    "is a language link, but that page doesn't link back, so search engines ignore it",
};

/** The site-wide `<link rel="alternate">` BaseLayout emits for llms.txt. */
const SITE_LLMS_LINK =
  /<link rel="alternate" type="text\/markdown" href="[^"]*llms\.txt" title="llms\.txt"\s*\/?>/;

/** Moves each language's 404 page to where Cloudflare looks for it. A missing
 *  URL there gets the nearest `404.html` above it, but Astro writes that file
 *  only for the root 404 page: a language's is built as
 *  `<locale>/404/index.html`. */
function moveLocalised404s(distPath: string, localePaths: string[]): void {
  for (const locale of localePaths) {
    const built = join(distPath, locale, "404", "index.html");
    if (existsSync(built)) renameSync(built, join(distPath, locale, "404.html"));
  }
}

type BuildDone = NonNullable<AstroIntegration["hooks"]["astro:build:done"]>;

/** An integration that runs `run` from the last `astro:build:done` hook.
 *  Astro runs that hook in integration order, so running last lets the
 *  post-build work see every file other integrations write there. The theme
 *  appends this in its own `astro:config:setup`, which puts it after every
 *  integration the site lists. One that another integration appends later
 *  still lands after it, so a copy that is not last at its own setup appends
 *  a fresh copy and leaves `run` to that one. Astro re-parses the config
 *  between setups, which copies integration objects but keeps their hook
 *  functions, so the check compares hook functions. */
function lastBuildDone(run: BuildDone): AstroIntegration {
  let isLast = false;
  const buildDone: BuildDone = async (params) => {
    if (isLast) await run(params);
  };
  return {
    name: "astro-theme-university:post-build",
    hooks: {
      "astro:config:setup": ({ config, updateConfig }) => {
        isLast = config.integrations.at(-1)?.hooks["astro:build:done"] === buildDone;
        if (!isLast) updateConfig({ integrations: [lastBuildDone(run)] });
      },
      "astro:build:done": buildDone,
    },
  };
}

export default function universityTheme(options: ThemeOptions = {}): AstroIntegration {
  const shouldSearch = options.search !== false;
  const shouldWriteSitemap = options.sitemap !== false;
  const shouldCheckLinks = options.checkLinks !== false;
  const shouldCheckA11y = options.checkA11y !== false;
  const shouldCheckTokens = options.checkTokens !== false;
  const shouldGenerateLlmsTxt = Boolean(options.llmsTxt);
  const llmsExtra = typeof options.llmsTxt === "object" ? options.llmsTxt.extra : undefined;
  const shouldAddMdx = options.mdx !== false;
  const shouldAddIcon = options.icon !== false;
  const shouldAddFonts = options.fonts !== false;
  const preloadFonts = options.preloadFonts ?? ["--font-public-sans"];
  const imageFormat: ImageOutputFormat = options.imageFormat ?? "webp";
  if (
    options.decks !== undefined &&
    typeof options.decks?.astromotion?.astromotion !== "function"
  ) {
    throw new Error(
      'astro-theme-university: `decks` takes `{ astromotion }`, the module from `import * as astromotion from "astromotion"`, plus any deck options. Leave `decks` out for a site without decks.',
    );
  }
  const astromotionModule = options.decks?.astromotion;

  let srcDir: string;
  let siteUrl: string;
  let basePath: string;
  let linkOptions: LinkCheckOptions;
  let localePaths: string[] = [];
  let isServerRendered = false;
  // Every registered font cssVariable (theme + site + other integrations),
  // resolved in astro:config:done once the config is final.
  let registeredFontVariables: string[] = [];
  let projectRootUrl: URL | undefined;
  let cacheDirPath: string | undefined;
  let citation: Citation | null = null;

  return {
    name: "astro-theme-university",
    hooks: {
      "astro:config:setup": async ({ updateConfig, config, injectRoute, injectScript, logger }) => {
        srcDir = fileURLToPath(config.srcDir);
        basePath = config.base;
        linkOptions = {
          base: config.base,
          site: config.site,
          redirects: config.redirects,
          trailingSlash: config.trailingSlash,
        };
        localePaths = (config.i18n?.locales ?? []).map((locale) =>
          typeof locale === "string" ? locale : locale.path,
        );
        isServerRendered = config.output === "server";
        projectRootUrl = config.root;
        // Deployed page URLs live under config.base, not at the site root.
        siteUrl = new URL(config.base, config.site || "https://example.com").href;

        if (options.citation !== false) {
          const cffPath = fileURLToPath(new URL(options.citation ?? "CITATION.cff", config.root));
          if (existsSync(cffPath)) {
            citation = parseCitation(parseYaml(readFileSync(cffPath, "utf-8")) ?? {});
            if (!citation) throw new Error(`${cffPath} needs a title and at least one author`);
          } else if (options.citation) {
            throw new Error(`citation: ${cffPath} does not exist`);
          }
        }

        for (const spec of [options.brandCss ?? []].flat()) {
          injectScript("page-ssr", `import ${JSON.stringify(spec)};`);
        }

        const existingIntegrationNames = new Set(config.integrations.map((i) => i.name));
        const extraIntegrations: AstroIntegration[] = [];
        if (shouldAddMdx && !existingIntegrationNames.has("@astrojs/mdx")) {
          extraIntegrations.push(mdx());
        }
        if (shouldAddIcon && !existingIntegrationNames.has("astro-icon")) {
          // astro-icon 1.2 reports a missing default src/icons directory as a
          // warning, even when the site uses Iconify collections exclusively.
          // Preserve consumer-local icons when the directory exists; otherwise
          // load the package's tracked empty collection.
          const consumerIconDir = fileURLToPath(new URL("src/icons/", config.root));
          extraIntegrations.push(
            icon(existsSync(consumerIconDir) ? undefined : { iconDir: emptyIconDir }),
          );
        }
        let deckRemarkPlugins: RemarkPlugins = [];
        if (options.decks) {
          const { astromotion: deckModule, ...deckOptions } = options.decks;
          if (existingIntegrationNames.has("astromotion")) {
            logger.info(
              "astromotion is registered by the site, so its registration and remark plugins stay in charge; the theme uses `decks.astromotion` for deck text in the llms outputs.",
            );
          } else {
            extraIntegrations.push(
              deckModule.astromotion({
                theme: themeDeckCss,
                ...(shouldAddFonts ? { fontVariables: ["--font-public-sans"] } : {}),
                ...deckOptions,
              }),
            );
            deckRemarkPlugins = deckModule.deckRemarkPlugins;
          }
        }
        // Last, after any astromotion registered above: its own build:done
        // copies the deck assets the link check looks for.
        extraIntegrations.push(lastBuildDone(postBuild));
        updateConfig({ integrations: extraIntegrations });

        // Prefetch every link on hover unless the site configures prefetch
        // itself, so a cross-document view transition rarely waits on the
        // network.
        if (config.prefetch === undefined) {
          updateConfig({ prefetch: { prefetchAll: true } });
        }

        if (shouldAddFonts) {
          const existingFontNames = new Set(
            (config.fonts ?? []).map((f: { name: string }) => f.name),
          );
          const themeFonts = [
            {
              name: "Public Sans",
              cssVariable: "--font-public-sans",
              provider: fontProviders.google(),
              // Variable font: one file per style covers every weight the
              // styles use (400 body, 600 headings, 700 strong). Without
              // this Astro defaults to weight 400 only and browsers fake
              // the rest with synthetic bold.
              weights: ["100 900"] as [string, ...string[]],
            },
            {
              name: "Roboto Mono",
              cssVariable: "--font-roboto-mono",
              provider: fontProviders.google(),
              weights: ["400", "700"] as [string, ...string[]],
              styles: ["normal"] as ["normal", ...("normal" | "italic" | "oblique")[]],
              fallbacks: ["monospace"],
            },
          ].filter((f) => !existingFontNames.has(f.name));
          if (themeFonts.length > 0) {
            updateConfig({ fonts: themeFonts });
          }
        }

        if (options.defaultLayout) {
          const layoutUrl = new URL(options.defaultLayout, config.root);
          if (!existsSync(fileURLToPath(layoutUrl))) {
            logger.warn(
              `defaultLayout "${options.defaultLayout}" does not exist at ${fileURLToPath(
                layoutUrl,
              )}`,
            );
          }
        }

        const pagesDir = fileURLToPath(new URL("pages", config.srcDir));
        const has404 = ["404.astro", "404.md", "404.mdx"].some((f) =>
          existsSync(join(pagesDir, f)),
        );
        if (!has404) {
          injectRoute({
            pattern: "/404",
            entrypoint: "astro-theme-university/pages/404.astro",
          });
        }

        updateConfig({
          markdown: {
            processor: unified({
              remarkPlugins: [
                ...(options.extraRemarkPluginsBefore ?? []),
                remarkCustomHeadingId,
                remarkDirective,
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- remark-smartypants' unified Plugin type isn't assignable to Astro's RemarkPlugin (distinct unified copies)
                [remarkSmartypants as RemarkPlugin, { dashes: "oldschool" }],
                remarkCallout,
                ...(options.defaultLayout
                  ? [
                      [
                        remarkDefaultLayout,
                        {
                          layoutPath: fileURLToPath(new URL(options.defaultLayout, config.root)),
                        },
                      ] as [RemarkPlugin, unknown],
                    ]
                  : []),
                ...(options.extraRemarkPlugins ?? []),
                // Last: each deck plugin gates on `.deck.mdx`, so ordinary
                // pages pass through untouched.
                ...deckRemarkPlugins,
              ],
              rehypePlugins: [
                ...headingAnchorPlugins,
                rehypeTableWrap,
                ...(options.extraRehypePlugins ?? []),
                // Last, so links produced by consumer rehype plugins are
                // rewritten too. No-op when base is "/".
                [rehypeBaseLinks, { base: config.base }],
              ],
            }),
            shikiConfig: {
              themes: {
                light: themeLight,
                dark: themeDark,
              },
              defaultColor: false,
              // Shiki's markdown grammar embeds YAML lazily, and Astro loads
              // grammars only for the fence languages it meets, so a
              // ```markdown fence's frontmatter renders unhighlighted unless
              // YAML is already loaded.
              langs: yamlGrammar,
            },
          },
          vite: {
            css: {
              transformer: "lightningcss",
              lightningcss: {
                // The theme's real browser floor is set by oklch relative
                // colour syntax, which lightningcss can't downlevel and
                // ships raw — and every browser that has it also has native
                // light-dark(). Left to Vite's default conservative targets,
                // lightningcss splits each light-dark() into a
                // var(--lightningcss-light/dark) pair whose :root flip
                // declarations are only emitted next to a color-scheme
                // declaration; a stylesheet using light-dark() that loads on
                // a page without one (brand CSS on an astromotion deck page,
                // which never loads base.css) then resolves every such token
                // to invalid two-colour junk. Declaring the floor keeps
                // light-dark() native and self-contained.
                // Encoding: major << 16 | minor << 8.
                targets: {
                  chrome: 123 << 16,
                  edge: 123 << 16,
                  firefox: 128 << 16,
                  safari: (17 << 16) | (5 << 8),
                },
              },
            },
            ssr: {
              noExternal: ["@astro-community/astro-embed-youtube"],
            },
            plugins: [
              // BaseLayout renders <Font> for each of these variables so the
              // registered webfonts actually reach the page as @font-face
              // rules (registering fonts in config alone emits nothing).
              // Mirrors astromotion's virtual:astromotion/fonts pattern.
              // Covers EVERY font in the final config — the theme pair plus
              // anything the site registers itself — so site-registered fonts
              // aren't silently dropped; empty when nothing is registered so
              // the layout degrades cleanly.
              {
                name: "astro-theme-university:fonts",
                resolveId(id: string) {
                  if (id === "virtual:astro-theme-university/fonts") {
                    return "\0virtual:astro-theme-university/fonts";
                  }
                  return null;
                },
                load(id: string) {
                  if (id === "\0virtual:astro-theme-university/fonts") {
                    // registeredFontVariables is resolved in astro:config:done;
                    // Vite only loads this module afterwards (dev request /
                    // build), so the array is final by the time we serialise.
                    const preload = preloadFonts.filter((v) => registeredFontVariables.includes(v));
                    return (
                      `export const fontVariables = ${JSON.stringify(registeredFontVariables)};\n` +
                      `export const preloadFontVariables = ${JSON.stringify(preload)};\n`
                    );
                  }
                  return null;
                },
              },
              // Advertises the generated /llms.txt to agent visitors via a
              // <link rel="alternate" type="text/markdown"> in every page head.
              // Only set when llmsTxt generation is on, so the link never points
              // at a file that wasn't built (which would also trip the link
              // checker). base-path-aware: the file lands at the dist root,
              // served under config.base.
              {
                name: "astro-theme-university:llms",
                resolveId(id: string) {
                  if (id === "virtual:astro-theme-university/llms") {
                    return "\0virtual:astro-theme-university/llms";
                  }
                  return null;
                },
                load(id: string) {
                  if (id === "\0virtual:astro-theme-university/llms") {
                    const llmsTxtHref = shouldGenerateLlmsTxt
                      ? `${basePath.replace(/\/?$/, "/")}llms.txt`
                      : null;
                    return (
                      `export const llmsTxtHref = ${JSON.stringify(llmsTxtHref)};\n` +
                      `export const citation = ${JSON.stringify(citation)};\n`
                    );
                  }
                  return null;
                },
              },
              // The output format Card and Hero pass to <Image>. A virtual
              // module rather than a prop threaded through every layout: the
              // components sit three or four levels below the pages that use
              // them, so a prop would have to be repeated at every call site
              // (and remembered at every new one) to change one build-wide
              // decision. Per-call-site overrides still work via the
              // `imageFormat` prop.
              {
                name: "astro-theme-university:images",
                resolveId(id: string) {
                  if (id === "virtual:astro-theme-university/images") {
                    return "\0virtual:astro-theme-university/images";
                  }
                  return null;
                },
                load(id: string) {
                  if (id === "\0virtual:astro-theme-university/images") {
                    return `export const imageFormat = ${JSON.stringify(imageFormat)};\n`;
                  }
                  return null;
                },
              },
            ],
          },
        });
      },
      "astro:config:done": ({ config, logger }) => {
        registeredFontVariables = (config.fonts ?? []).map((f) => f.cssVariable);
        // The a11y scan caches per-page results under Astro's own cacheDir
        // (node_modules/.astro by default), namespaced to this package —
        // consumers that persist that directory across CI runs (as they
        // already do for the image transform cache) get incremental scans
        // for free.
        cacheDirPath = join(fileURLToPath(config.cacheDir), "astro-theme-university");
        // Only validate an explicit preloadFonts list — the default entry is
        // legitimately absent under fonts: false.
        if (options.preloadFonts) {
          for (const cssVariable of options.preloadFonts) {
            if (!registeredFontVariables.includes(cssVariable)) {
              logger.warn(
                `preloadFonts entry "${cssVariable}" does not match any registered font cssVariable`,
              );
            }
          }
        }
      },
    },
  };

  /** The post-build work, run from the last `astro:build:done` hook (see
   *  `lastBuildDone`). */
  async function postBuild({ dir, pages, logger }: Parameters<BuildDone>[0]): Promise<void> {
    const distPath = fileURLToPath(dir);
    moveLocalised404s(distPath, localePaths);
    if (shouldSearch && projectRootUrl) {
      // Search is on by default, so check for the consumer's own pagefind
      // bin before the checks (it is the exact thing npx runs): `npx`
      // alone would download an unpinned version from the registry
      // mid-build. pagefind's `exports` map blocks resolving its
      // package.json, so the bin is the install signal. The CLI, unlike
      // pagefind's Node API, reads the site's pagefind.yml.
      const pagefindBins = ["pagefind", "pagefind.cmd"].map((bin) =>
        fileURLToPath(new URL(`node_modules/.bin/${bin}`, projectRootUrl)),
      );
      if (!pagefindBins.some((bin) => existsSync(bin))) {
        throw new Error(
          "search is enabled but pagefind is not installed. " +
            "Add pagefind as a devDependency, or pass `search: false` to universityTheme().",
        );
      }
    }

    if (shouldCheckA11y) {
      const { checked, reused, violations } = await checkA11y(distPath, cacheDirPath);
      if (violations.length === 0) {
        const reuse = reused > 0 ? ` (${reused} unchanged, reused from cache)` : "";
        logger.info(`Checked ${checked} pages${reuse} — no accessibility violations.`);
      } else {
        const lines = violations.map(
          (v) => `  ${v.page}: ${v.id} (${v.impact}) — ${v.description}\n    ${v.helpUrl}`,
        );
        throw new Error(
          `Found ${violations.length} accessibility violation(s):\n${listHead(lines)}`,
        );
      }
    }

    if (shouldCheckTokens) {
      const { checked, violations } = await checkTokens(distPath);
      if (violations.length === 0) {
        logger.info(`Checked ${checked} style files — every theme token resolves.`);
      } else {
        const lines = violations.map(
          (v) => `  ${v.file}: var(${v.token}) is not defined by the theme or brand layer`,
        );
        throw new Error(
          `Found ${violations.length} undefined theme token reference(s). ` +
            `A var(--at-*) fallback silently replaces the token with a literal that no longer ` +
            `follows the colour scheme, so this is checked rather than allowed to degrade. ` +
            `Use a token the theme defines, or your own prefix for your own variables:\n${listHead(lines)}`,
        );
      }
    }

    if (shouldGenerateLlmsTxt) {
      const entries = await readSiteEntries(srcDir);

      // Decks are injected routes fed from src/decks, so the content
      // collector cannot see them. astromotion pairs each deck's readable
      // text with the URL it builds at and drops `published: false` decks.
      // Unlisted decks come back flagged: they get a markdown twin, so an
      // agent handed the deck's URL can read it, but stay out of llms.txt
      // and llms-full.txt.
      if (astromotionModule && projectRootUrl) {
        // A deck restates pages the full text already carries, so it is
        // indexed and gets a markdown twin but stays out of llms-full.txt.
        const decks = await astromotionModule.deckTextEntries({
          root: fileURLToPath(projectRootUrl),
          includeUnlisted: true,
        });
        entries.push(...decks.map((deck) => ({ ...deck, excludeFromFullText: true })));
      }

      // Entry URLs come from source file paths, not the router — catch
      // the drift where a markdown file exists but no route renders it.
      const unrouted = findUnroutedEntries(distPath, entries);
      if (unrouted.length > 0) {
        const lines = unrouted.map((url) => `  ${url}`);
        throw new Error(
          `Found ${unrouted.length} llms.txt entr${unrouted.length === 1 ? "y" : "ies"} with no built page in dist (every markdown file under src/content or src/pages, and every deck under src/decks, must be rendered at the URL its path implies):\n${listHead(lines)}`,
        );
      }

      // Each page's markdown twin sits beside its HTML, and the page's
      // head points at it — so an agent handed one URL gets that page as
      // markdown, not the whole-site index.
      const pageBase = basePath.replace(/\/?$/, "/");
      for (const entry of entries) {
        const page = builtPagePath(distPath, entry);
        if (!page) continue;
        const twin = markdownPath(page);
        writeFileSync(join(distPath, twin), renderEntryMarkdown(entry, siteUrl, citation));
        const htmlPath = join(distPath, page);
        const html = readFileSync(htmlPath, "utf-8");
        const link = `<link rel="alternate" type="text/markdown" href="${pageBase}${twin.split(sep).join("/")}" title="Markdown">`;
        // The page's own twin supersedes the site-wide llms.txt link the
        // layout emits; a page with no twin keeps that one.
        const withLink = SITE_LLMS_LINK.test(html)
          ? html.replace(SITE_LLMS_LINK, link)
          : html.replace("</head>", `${link}</head>`);
        writeFileSync(htmlPath, withLink);
      }

      const preamblePath = join(srcDir, "llms.md");
      const preamble = existsSync(preamblePath) ? readFileSync(preamblePath, "utf-8") : undefined;
      const llmsTxtOptions = {
        siteName: options.name || "Site",
        siteUrl,
        preamble,
        extra: await llmsExtra?.(),
        citation,
      };
      const fullText = generateLlmsFullTxt(llmsTxtOptions, entries);
      writeFileSync(join(distPath, "llms-full.txt"), fullText);
      writeFileSync(
        join(distPath, "llms.txt"),
        generateLlmsTxt({ ...llmsTxtOptions, fullTextLength: fullText.length }, entries),
      );
      logger.info(`Generated llms.txt and llms-full.txt (${entries.length} entries).`);
    }

    // A server-rendered site has pages that aren't in the build, so only the
    // site itself can list them all.
    const { base, site } = linkOptions;
    if (shouldWriteSitemap && site && !isServerRendered) {
      if (existsSync(join(distPath, "sitemap.xml"))) {
        logger.info("Kept the site's own sitemap.xml.");
      } else {
        const pathnames = pages.map(({ pathname }) => pathname);
        const listed = await writeSitemap(distPath, pathnames, { base, site });
        logger.info(`Generated sitemap.xml (${listed} pages).`);
      }
    }

    // After llms.txt and the sitemap, so links to those files resolve.
    if (shouldCheckLinks) {
      const { checked, violations } = await checkLinks(distPath, linkOptions);
      if (violations.length === 0) {
        logger.info(`Checked ${checked} pages — every internal link resolves.`);
      } else {
        const lines = violations.map(
          (v) => `  ${v.page}: ${v.link} ${LINK_PROBLEMS[v.problem](linkOptions)}`,
        );
        throw new Error(`Found ${violations.length} internal link problem(s):\n${listHead(lines)}`);
      }
    }

    // Last, so a failing check doesn't pay for an index.
    if (shouldSearch) {
      await execFileAsync("npx", ["pagefind", "--site", distPath]);
      logger.info("Search index built.");
    }
  }
}
