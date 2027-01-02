import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { parseHTML } from "linkedom";

export async function collectHtmlFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true });
  return entries
    .filter((entry) => entry.endsWith(".html"))
    .toSorted()
    .map((entry) => join(dir, entry));
}

export interface LinkCheckOptions {
  /** The site's `base`; "" or "/" for none. */
  base: string;
  /** The site's `site` URL. Search links are full URLs, so they are checked
   *  only when this says which of them are the site's own. */
  site?: string;
  /** The site's `redirects`: a link to a redirect source counts as resolved. */
  redirects?: Record<string, unknown>;
  /** The site's `trailingSlash` policy for internal page links. */
  trailingSlash?: "always" | "never" | "ignore";
}

export type LinkProblem =
  | "missing"
  | "outside-base"
  | "trailing-slash"
  | "second-canonical"
  | "not-original"
  | "omits-itself"
  | "one-way";

export interface LinkViolation {
  page: string;
  link: string;
  problem: LinkProblem;
}

// A scheme ("https:", "mailto:", "data:") or a protocol-relative "//host":
// outside the site, so not checked.
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/** The URL path a built page is served at, without the base:
 *  `about/index.html` → `/about/`, `about.html` → `/about`. */
export function pageUrlPath(file: string): string {
  return "/" + file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
}

export const withoutTrailingSlash = (path: string) =>
  path === "/" ? path : path.replace(/\/$/, "");

/** The dist file that serves `path` (a decoded URL path without the base), if
 *  there is one, across the layouts `build.format` produces: `/a/` from
 *  `a/index.html`, `/a` from `a`, `a/index.html` or `a.html`. */
export function servedFile(path: string, distFiles: ReadonlySet<string>): string | undefined {
  const p = path.slice(1);
  const candidates =
    p === "" || p.endsWith("/") ? [`${p}index.html`] : [p, `${p}/index.html`, `${p}.html`];
  return candidates.find((file) => distFiles.has(file));
}

export function decodePath(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/**
 * Check one built page's internal links (`a[href]`, `img[src]`) against the
 * files in dist.
 *
 * Under a base path, a root-absolute link that escapes the base is reported
 * before anything else: Astro writes dist without the base, so such a link
 * matches a real file locally while 404ing under the deployed sub-path. See
 * rehype-base-links.ts for the root-absolute-means-site-internal convention.
 *
 * @param page the page's URL path without the base (see `pageUrlPath`)
 * @param distFiles every file in dist, as `/`-separated paths relative to it
 */
export function checkPageLinks(
  document: Document,
  page: string,
  distFiles: ReadonlySet<string>,
  { base, redirects = {}, trailingSlash = "ignore" }: LinkCheckOptions,
): LinkViolation[] {
  const b = base.replace(/\/$/, "");
  const redirectSources = new Set(Object.keys(redirects).map(withoutTrailingSlash));
  const links = new Set([
    ...Array.from(document.querySelectorAll("a[href]"), (el) => el.getAttribute("href") ?? ""),
    ...Array.from(document.querySelectorAll("img[src]"), (el) => el.getAttribute("src") ?? ""),
  ]);
  const violations: LinkViolation[] = [];

  for (const raw of links) {
    const link = raw.trim();
    if (!link || link.startsWith("#") || EXTERNAL.test(link)) continue;

    let path = new URL(link, `http://site${page}`).pathname;
    if (link.startsWith("/") && b) {
      if (path !== b && !path.startsWith(`${b}/`)) {
        violations.push({ page, link, problem: "outside-base" });
        continue;
      }
      path = path.slice(b.length) || "/";
    }
    path = decodePath(path);

    if (redirectSources.has(withoutTrailingSlash(path))) continue;
    if (!servedFile(path, distFiles)) {
      violations.push({ page, link, problem: "missing" });
      continue;
    }
    const lastSegment = path.slice(path.lastIndexOf("/") + 1);
    const slashOk =
      trailingSlash === "always"
        ? path.endsWith("/") || lastSegment.includes(".")
        : trailingSlash === "never"
          ? path === "/" || !path.endsWith("/")
          : true;
    if (!slashOk) violations.push({ page, link, problem: "trailing-slash" });
  }
  return violations;
}

/** The links in a page's head that search engines read: its canonical links,
 *  and an `hreflang` link for each language it is in. */
interface SearchLinks {
  canonicals: string[];
  languages: string[];
}

/** `link` as a decoded URL path without the base; undefined when it's on
 *  another site. */
export function sitePath(link: string, base: string, site: string): string | undefined {
  const b = base.replace(/\/$/, "");
  const { origin, pathname } = new URL(link, site);
  const isOwn = origin === new URL(site).origin && (pathname === b || pathname.startsWith(`${b}/`));
  return isOwn ? decodePath(pathname.slice(b.length) || "/") : undefined;
}

const ERROR_PAGE = /(?:^|\/)(?:404|500)\.html$/;

/** A page's search links; undefined for one that search engines don't list: an
 *  error page, or one marked `noindex` (as Astro's redirect pages are). */
export function readSearchLinks(document: Document, file: string): SearchLinks | undefined {
  const robots = document.querySelector('head meta[name="robots"]')?.getAttribute("content");
  if (robots?.includes("noindex") || ERROR_PAGE.test(file)) return undefined;
  const hrefs = (selector: string) =>
    Array.from(document.querySelectorAll(selector), (el) => el.getAttribute("href") ?? "");
  return {
    canonicals: hrefs('head link[rel="canonical"]'),
    languages: [...new Set(hrefs('head link[rel="alternate"][hreflang]'))],
  };
}

/**
 * Check the search links of every page against each other. Google ignores a
 * language link that the page it names doesn't return, and will likely ignore
 * all the canonical links of a page with more than one. A canonical link to a
 * page that is hidden from search, or that names another page as its own
 * original, leaves search engines to guess.
 *
 * @param pages the search links of each page that search engines list, by its
 *   file in dist
 * @param distFiles every file in dist, as `/`-separated paths relative to it
 */
function checkSearchLinks(
  pages: ReadonlyMap<string, SearchLinks>,
  distFiles: ReadonlySet<string>,
  { base, site }: LinkCheckOptions,
): LinkViolation[] {
  if (!site) return [];
  /** The dist file served at `link`, if this site has one. */
  const fileAt = (link: string): string | undefined => {
    const path = sitePath(link, base, site);
    return path && servedFile(path, distFiles);
  };
  const isOriginal = (file: string) =>
    pages.get(file)?.canonicals.every((link) => fileAt(link) === file) ?? false;
  const violations: LinkViolation[] = [];

  for (const [file, { canonicals, languages }] of pages) {
    const page = pageUrlPath(file);
    if (canonicals.length > 1) {
      violations.push({ page, link: canonicals[1], problem: "second-canonical" });
    }
    for (const link of new Set([...canonicals, ...languages])) {
      if (sitePath(link, base, site) && !fileAt(link)) {
        violations.push({ page, link, problem: "missing" });
      }
    }
    for (const link of canonicals) {
      const named = fileAt(link);
      if (named && named !== file && !isOriginal(named)) {
        violations.push({ page, link, problem: "not-original" });
      }
    }
    if (languages.length === 0) continue;
    if (!languages.some((link) => fileAt(link) === file)) {
      violations.push({ page, link: page, problem: "omits-itself" });
      continue;
    }
    for (const link of languages) {
      const other = fileAt(link);
      if (other && !pages.get(other)?.languages.some((back) => fileAt(back) === file)) {
        violations.push({ page, link, problem: "one-way" });
      }
    }
  }
  return violations;
}

/** Every file in dist, as `/`-separated paths relative to it. */
export async function listDistFiles(distDir: string): Promise<Set<string>> {
  const entries = await readdir(distDir, { recursive: true, withFileTypes: true });
  return new Set(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(distDir, join(entry.parentPath, entry.name)).split(sep).join("/")),
  );
}

/** Check every built page's internal links (see `checkPageLinks`) and search
 *  links (see `checkSearchLinks`). */
export async function checkLinks(
  distDir: string,
  options: LinkCheckOptions,
): Promise<{ checked: number; violations: LinkViolation[] }> {
  const distFiles = await listDistFiles(distDir);
  const pages = [...distFiles].filter((file) => file.endsWith(".html")).toSorted();
  const violations: LinkViolation[] = [];
  const searchLinks = new Map<string, SearchLinks>();
  for (const file of pages) {
    const { document } = parseHTML(await readFile(join(distDir, file), "utf-8"));
    violations.push(...checkPageLinks(document, pageUrlPath(file), distFiles, options));
    const found = readSearchLinks(document, file);
    if (found) searchLinks.set(file, found);
  }
  violations.push(...checkSearchLinks(searchLinks, distFiles, options));
  return { checked: pages.length, violations };
}
