// The default reads Astro's injected BASE_URL without requiring astro/client
// types, so this module stays in the pure-TS typecheck closure (index.ts
// imports it via rehype-base-links).
// (The textual `import.meta.env` must survive: Vite substitutes it at build.)
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ImportMeta has no `env` without astro/client types, and `import.meta.env` must stay textual for Vite
const metaEnv: unknown = (import.meta as { env?: unknown }).env;
const metaBaseUrl: string | undefined =
  typeof metaEnv === "object" &&
  metaEnv !== null &&
  "BASE_URL" in metaEnv &&
  typeof metaEnv.BASE_URL === "string"
    ? metaEnv.BASE_URL
    : undefined;

export function withBase(href: string, base: string = metaBaseUrl ?? "/"): string {
  if (!href || !href.startsWith("/") || href.startsWith("//")) return href;
  const b = base.replace(/\/$/, "");
  if (!b) return href;
  if (href.startsWith(b + "/") || href === b) return href;
  return b + href;
}

/** `href` as a full URL on `site`. Undefined when it is a path and the site
 *  declares no origin to put it on. */
export function absoluteUrl(href: string, site: URL | undefined): string | undefined {
  return URL.canParse(href, site) ? new URL(href, site).href : undefined;
}

const trimTrailingSlashes = (path: string) => path.replace(/\/+$/, "");

/** Whether a nav link to `href` marks the page at `currentPath` as current.
 *  The site root matches only itself; any other link matches its own page and
 *  the pages below it, by whole path segments (`/blog` is not current on
 *  `/blogroll/`). */
export function isCurrentLink(
  currentPath: string,
  href: string,
  base: string = metaBaseUrl ?? "/",
): boolean {
  const current = trimTrailingSlashes(currentPath);
  const target = trimTrailingSlashes(withBase(href, base));
  if (current === target) return true;
  return target !== trimTrailingSlashes(withBase("/", base)) && current.startsWith(`${target}/`);
}

/** The view-transition-name that pairs a card linking to `path` with the title
 *  of the page served at `path`, so the one morphs into the other. Characters
 *  that aren't valid in a CSS identifier become hyphens. */
export function cardTitleTransitionName(path: string): string {
  const slug = path.replace(/^\/|\/$/g, "").replace(/\//g, "-");
  return `card-title-${slug}`.replace(/[^\w\u0080-\uFFFF-]/g, "-");
}
