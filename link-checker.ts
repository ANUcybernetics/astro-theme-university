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
  /** The site's `redirects`: a link to a redirect source counts as resolved. */
  redirects?: Record<string, unknown>;
  /** The site's `trailingSlash` policy for internal page links. */
  trailingSlash?: "always" | "never" | "ignore";
}

export type LinkProblem = "missing" | "outside-base" | "trailing-slash";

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

const withoutTrailingSlash = (path: string) => (path === "/" ? path : path.replace(/\/$/, ""));

/** The dist files that can serve `path` (a decoded URL path without the
 *  base), across the layouts `build.format` produces: `/a/` from
 *  `a/index.html`, `/a` from `a`, `a/index.html` or `a.html`. */
function candidateFiles(path: string): string[] {
  const p = path.slice(1);
  if (p === "" || p.endsWith("/")) return [`${p}index.html`];
  return [p, `${p}/index.html`, `${p}.html`];
}

function decodePath(path: string): string {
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
  html: string,
  page: string,
  distFiles: ReadonlySet<string>,
  { base, redirects = {}, trailingSlash = "ignore" }: LinkCheckOptions,
): LinkViolation[] {
  const b = base.replace(/\/$/, "");
  const redirectSources = new Set(Object.keys(redirects).map(withoutTrailingSlash));
  const { document } = parseHTML(html);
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
    if (!candidateFiles(path).some((file) => distFiles.has(file))) {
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

/** Check every built page's internal links (see `checkPageLinks`). */
export async function checkLinks(
  distDir: string,
  options: LinkCheckOptions,
): Promise<{ checked: number; violations: LinkViolation[] }> {
  const entries = await readdir(distDir, { recursive: true, withFileTypes: true });
  const distFiles = new Set(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(distDir, join(entry.parentPath, entry.name)).split(sep).join("/")),
  );
  const pages = [...distFiles].filter((file) => file.endsWith(".html")).toSorted();
  const violations: LinkViolation[] = [];
  for (const file of pages) {
    const html = await readFile(join(distDir, file), "utf-8");
    violations.push(...checkPageLinks(html, pageUrlPath(file), distFiles, options));
  }
  return { checked: pages.length, violations };
}
