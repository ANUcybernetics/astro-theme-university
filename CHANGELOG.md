# Changelog

## 0.27.0

**Canonical and language links for sites in several languages.** `BaseLayout`
takes `canonical`, for a page that repeats another page's text (such as the
English, until it's translated), and `alternates`, for the `hreflang` links
between a page's languages. A page whose `canonical` names another page, or that
is `unlisted`, emits no language links, so a layout can pass `alternates` on
every page. A site that adds a canonical link in the `head` slot has two on that
page, and Google will likely ignore both: pass the prop and drop the link.

**`checkLinks` checks canonical and language links.** When the Astro config sets
`site`, the build fails on a page with two canonical links, on a canonical link
to a page that is `noindex` or names another page itself, on language links that
leave out the page they're on or that the other page doesn't return, and on
either kind pointing at a page that isn't in the build. Error pages and pages
marked `noindex` are skipped.

**The theme writes the sitemap.** A static site that sets `site` gets a
`/sitemap.xml` of its pages, without those that are `unlisted` (or `noindex` for
any other reason) or whose `canonical` names another page. A site that uses
`@astrojs/sitemap` can remove it, along with any `filter` that repeats which
pages are unlisted. The sitemap is then at `/sitemap.xml` rather than
`/sitemap-index.xml`, so update the address in `robots.txt`. A build that
already has a `sitemap.xml` keeps its own, and `sitemap: false` turns this off.

**Each language can have its own 404 page.** For every locale in Astro's `i18n`
config, the build moves `/<locale>/404/index.html` to `/<locale>/404.html`,
where Cloudflare looks for it. A site that moves them itself can drop that code.

## 0.26.3

**The accessibility check uses at most eight workers.** It started one per CPU
core, and each can hold 1 to 2 GB while it scans a site of thousands of pages,
so a cold build on a machine with many cores could use up its memory. On a
48-core machine, checking a 13,000-page site from scratch now takes about 17 GB
and 48 seconds, where it took 43 GB and 28 seconds. A machine with eight cores
or fewer checks as before.

## 0.26.2

**`decks: { ogImageAlt }` gives the decks' social card its alt text.** The
`decks` options accept astromotion v0.41.2's `ogImageAlt`, the alt text for
`ogImage`, so a deck page's card carries `og:image:alt` and `twitter:image:alt`
like every other page's. A deck whose frontmatter sets its own `image` takes
only its own `imageAlt`.

## 0.26.1

**Post-build work runs last.** The link, accessibility and token checks, the
llms outputs and the search index run after every other integration's
`astro:build:done` hook, wherever the site lists the theme, so they see the
files other integrations write there: astromotion's deck assets under
`decks: { astromotion }`, or an endpoint another integration generates. A site
that moved an integration before the theme to get past the link check can list
it anywhere, and one that registered `astromotion()` itself for that reason can
drop the registration and keep `decks: { astromotion, … }`. The build log names
this step `astro-theme-university:post-build`.

**A page's social card brings its own alt text.** The site config's
`socialImage` and `socialImageAlt` are the card for every page that sets none.
An MDX page whose frontmatter sets `socialImage` gets only its own
`socialImageAlt`, and no `og:image:alt` without one, where it used to inherit
the site card's description. The starter sets a site card.

**`searchable={false}` keeps a page out of the site search only.** BaseLayout's
`searchable` prop (default `true`, also settable in MDX frontmatter) marks the
page `data-pagefind-ignore="all"`, so Pagefind leaves it out, without the
`noindex` and llms.txt exclusion that come with `unlisted`. Pages 2+ of a
paginated listing are the case it is for.

**Built and tested on Astro 7.5.** The theme's peer range stays `astro ^7.0.0`
and a site on 7.5 changes nothing. `@astrojs/mdx` 8.2 needs Astro 7.5, so a site
still on 7.4 whose install resolves mdx 8.2 gets a peer warning until it updates
`astro`. The starter declares `astro ^7.5.0` and `@astrojs/mdx ^8.2.0`.

## 0.26.0

**Native view transitions; no client router.** Pages use cross-document view
transitions (`@view-transition { navigation: auto; }` in `base.css`, off under
`prefers-reduced-motion`) instead of Astro's `<ClientRouter />`. A card's title
morphs into the title of the page it links to, through an inline
`view-transition-name`, so a listing page carries no per-card `<style>` block.
Browsers without cross-document view transitions get ordinary navigations. Every
navigation is a full page load, and the theme's scripts run once per load. The
theme sets `prefetch: { prefetchAll: true }` when the site leaves `prefetch`
unset, matching the hover prefetch the client router enabled. Breaking:

- BaseLayout's `clientRouter` prop is removed; drop it from any call
- `astro:page-load`, `astro:after-swap` and the other client-router events do
  not fire: a site script that listens for them runs its setup at the top level
  of its module `<script>` instead
- `transition:name`, `transition:animate` and `transition:persist` in a site's
  own components have no effect without the client router; use
  `view-transition-name` in CSS or an inline style
- Hero's `transitionName` prop is set as an inline `view-transition-name`, so it
  must be a valid CSS identifier

**The nav works before and without script.** The desktop links are clickable and
focusable before the nav script runs. The collapsed mobile list is hidden in CSS
keyed off the toggle's `aria-expanded`, which is all the script sets. With
scripting off the toggle is hidden and the mobile links show open. The current
link is matched by whole path segments, and the home link only on the home page:
under a base path Home is current on the home page alone, and `/blog` is not
current on `/blogroll/`.

**One link check.** `checkLinks` runs a single in-house pass after the build:
every internal `<a href>` and `<img src>` on every built page must resolve to a
page or file in the build, honouring `redirects`, `trailingSlash`, the base path
and any `build.format`. Under a base path, root-absolute links that escape it
still fail. External links are not checked, and a directory with no index page
is not a link target. The theme drops `astro-broken-links-checker`, so builds
write no `.link-checker/` directory: delete it from the project, along with any
`.gitignore` entry for it.

**Search results are a list of links.** The search dialog's results are a plain
list: the arrow keys move focus between the input and the result links, and
Enter in the input follows the first result. The status line ("Searching…", "No
results…") is a live region. `.at-search-result--selected` is replaced by
`:focus-visible`.

**Sites pass astromotion in.** The theme no longer imports astromotion, and
astromotion is no longer a peer dependency of the theme, so a consumer's
lockfile has no git-hosted package under the theme for pnpm's
`blockExoticSubdeps` check to reject. A site with decks imports the module it
already depends on and passes it as `decks.astromotion`. Breaking:

- `decks: true` becomes `decks: { astromotion }`, with
  `import * as astromotion from "astromotion";` in `astro.config.ts`; the
  boolean form throws
- an object form gains the module beside its options:
  `decks: { astromotion, routePrefix: "/lectures" }`
- a site that registers `astromotion()` itself passes `decks: { astromotion }`
  too if its decks should appear in the llms outputs; the theme leaves the
  site's registration and remark plugins in charge and logs that at info level
  instead of warning. Without `decks` the llms outputs leave the decks out

**Deck options match astromotion.** `decks` needs astromotion 0.37 or later. It
takes astromotion's `head` and `injectRoutes`, and drops `shikiConfig`: the
theme registers mdx before astromotion, so decks always take the theme's Shiki
themes from `markdown.shikiConfig`, and the option had no effect. Remove
`shikiConfig` from any `decks` object.

**Fewer subpath exports.** `astro-theme-university/labels`,
`astro-theme-university/images` and `astro-theme-university/llms-txt` are
removed from `exports`; no known consumer imports them. The `ThemeLabels` type
stays exported from `astro-theme-university/types`.

**Table wrappers are named scroll regions.** The `.at-table-wrap` container
`rehypeTableWrap` puts around each table carries `tabindex="0"`, `role="region"`
and an `aria-label`: the table's caption, or "Table 1", "Table 2" and so on for
the tables on a page that have none. Safari does not focus scroll containers on
its own, so a wide table is keyboard-scrollable there too. The plugin takes a
`label` option for the word "Table". A hand-written `.at-table-wrap` is left as
it is: add the three attributes to it, with a name no other region on the page
has.

## 0.25.0

**Label–value lists lay themselves out.** A `<dl>` with no class is a two-column
grid: terms right-aligned against their values, the longest term sizing the
column, pairs spaced further apart than a term sits from its value. A `<div>`
around each pair joins the columns through subgrid. Give the list a class to opt
out. The footer's contact details use it, so `.at-footer-contact-details` is
gone.

**Stacked fields space themselves.** A label that follows an input, select or
textarea gets a top margin, so a plain run of labels and fields needs no wrapper
elements.

## 0.24.1

A citation title that ends in punctuation no longer gets a second full stop.

## 0.24.0

**Pages carry their citation.** A `CITATION.cff` at the project root (or named
by the new `citation` option) puts schema.org JSON-LD and a
`<link rel="cite-as">` in every page head. With `llmsTxt` on, llms.txt gains a
"Citing this site" block, and every markdown twin and every page in
llms-full.txt ends with its source URL, licence and a formatted citation.
`preferred-citation` fields win over the top level, so a citation can name an
issuing institution apart from the authors' affiliations. A site without the
file is unchanged.

## 0.22.0

**Every indexed page gets a markdown twin.** With `llmsTxt` on, each page in
llms.txt is also written as markdown beside its HTML (`/topics/x/` →
`/topics/x/index.html.md`), and that page's
`<link rel="alternate" type="text/markdown">` now points at its own twin instead
of the site-wide llms.txt. Pages outside the index keep the llms.txt link.

**llms.txt is sectioned and sized.** The page index is grouped into one `##`
section per top-level path with more than one page, headed by the listing page's
title; numbered URLs sort numerically (`week-10` after `week-9`); and a line
near the top links llms-full.txt with its approximate token count. Root-relative
links in `src/llms.md` are rewritten to absolute URLs under `site` and `base`.

**Decks stay out of llms-full.txt.** They are still listed and still get a
markdown twin, but their prose restates pages the full text already carries.
Needs astromotion 0.36, whose text export drops background and widget markers.

**`llmsTxt: { extra }`.** The object form takes a function returning markdown
placed between the preamble and the page index, for context a site generates
from its own data.

## 0.21.0

**Pages in other languages.** BaseLayout takes `lang` for `<html lang>` (it was
always `en`), `labels` to translate the theme's own chrome, and `homeHref` to
point the nav's logo at a language's home page. `labels` is a partial
`ThemeLabels` (`astro-theme-university/labels`); keys left out keep their
English defaults, so existing sites render as before. All three are also
`SiteConfig` fields.

**Nav links scroll rather than wrap.** On desktop a row of links too wide for
the content column now scrolls behind the fade it was always meant to show;
before, the list couldn't shrink, so the search button wrapped onto a line of
its own.

## 0.20.0

**Tables drop their zebra stripes for hairline row rules, and sit flush.** Body
rows are separated by a 1px `--at-divider` rule where alternate rows were
tinted, and the first and last columns lose their outer padding so a table's
text and rules line up with the prose around it. Decks get the same flush edges,
and a deck's row-header cells now carry the row rule too.

**Markdown column alignment works.** `:--` and `--:` reach the page as an
`align` attribute, which the theme's blanket `text-align: start` on every cell
overrode, so a right-aligned column rendered left-aligned. The theme now only
corrects the centred default of an unaligned `th`. Right-aligned cells also get
tabular lining figures.

Breaking: `--at-table-stripe` is gone. A brand layer or site that set it can
delete the declaration; one that reads it now fails `checkTokens`.

## 0.19.0

**Table headers are a rule, not a filled band.** The header row on the web is
now semibold text over a 2px rule in the brand colour, where it was a solid
`--at-primary` fill with contrasting text. Decks drop their header tint and
brand-coloured header text the same way and keep their softer rule. Zebra
striping is unchanged.

Breaking: `--at-table-header-bg` and `--at-table-header-text` are gone, replaced
by `--at-table-header-rule`; `--at-deck-table-header-bg` and
`--at-deck-table-header-text` are gone too. A site that set any of them should
set the rule token instead, and one that reads them now fails `checkTokens`.

## 0.17.1

**`checkTokens` no longer flags the theme's own opt-in hooks.** `deck.css` reads
`var(--at-deck-hero-scrim, ...)` and `var(--at-deck-impact-bg-image, none)` so a
consumer can replace that artwork, and leaving them unset is how you decline ---
nothing defines them by design. 0.17.0 could not tell those apart from an
invented name, since both are an undefined token behind a fallback, so every
site that ships a deck failed to build.

What separates them is authorship, not syntax: the check now also reads the
theme's own stylesheets and treats every `--at-*` the theme defines _or_
references as part of its vocabulary. A hook stays legal to reference, a name
the theme never uses is still an error, and adding a hook to `deck.css` needs no
second place updated.

## 0.17.0

**Undefined theme tokens fail the build.** A new post-build check, `checkTokens`
(on by default), reports every `var(--at-*)` reference to a custom property
nothing in the built CSS defines.

`--at-` is the theme's namespace, so a reference into it that resolves to
nothing is a typo or an invented name. A fallback makes it worse rather than
safer: `var(--at-background-muted, #eee8dc)` looks like a themed value but the
literal silently becomes the real one, and a literal does not follow the colour
scheme --- so the page reads as designed in one mode and unreadably in the
other. That is the one contrast failure the token-level check in `contrast.ts`
cannot see, because it proves the palette is AA-clean rather than that the page
used the palette. axe cannot see it either: it runs in JSDOM, where
`color-contrast` has no canvas to sample and lands in `incomplete`, which the
scan deliberately drops rather than emit thousands of non-verdicts.

Both halves are read out of `dist`, so the definitions are whatever the theme
and the brand layer actually shipped, and a consumer needs no token list of its
own. Give your own variables your own prefix.

## 0.16.0

**Decks in `llms.txt`.** On a site with decks in the build, `llmsTxt: true` now
lists each deck at the URL its route serves and carries its readable text into
`/llms-full.txt`, via astromotion's `deckTextEntries`. The decks were the one
part of a deck-bearing site an agent visitor couldn't read: they live under
`src/decks/` as injected routes, so the collector that walks `src/content` and
`src/pages` never saw them.

Speaker notes are included (they're already in the deck's HTML); authoring
comments are not (they're stripped from it). `published: false` and
`listed: false` decks are left out, as their content-collection equivalents are.
Nothing to configure: it applies whether the theme registered astromotion
through `decks` or the site registered it itself, and needs astromotion 0.30 or
newer --- an older pin builds as before, without its decks in the output.

The post-build check that every llms.txt entry has a page in dist now covers
deck entries too.

## 0.15.0

**`decks` option.** `universityTheme({ decks: true })` registers astromotion
with the theme's deck stylesheet and body font as defaults and appends the deck
remark plugins to the markdown chain the theme owns, replacing the three-part
wiring every deck-bearing site repeated
(`extraRemarkPlugins: deckRemarkPlugins`, an `astromotion()` block, and a
one-line `src/decks/theme.css`). Pass an object to forward astromotion options
(`routePrefix`, a custom `theme`, `shikiConfig`, …). A site that registers
astromotion itself keeps working: `decks` warns and steps aside. astromotion
stays an optional peer, loaded on demand.

**Removed:** `ContentLayout`'s `wide` prop (nothing read it) and `Footer`'s
`name` prop (never rendered; `BaseLayout` no longer forwards it). The palette
docs now state the contract as implemented: web-side semantic tokens derive from
`--at-primary`, `--at-tertiary` colours the info tokens, and `--at-secondary`
reaches only the deck tint scales.

## 0.14.7

`BaseLayout` emits a `<meta name="color-scheme">` derived from the `colorScheme`
prop, and both the no-flash inline script and the footer toggle keep it in step
with the resolved theme, so native controls and scrollbars match before the
stylesheet arrives. The footer toggle now binds on the initial load as well as
on `astro:page-load`; it used to depend on the ClientRouter dispatching that
event, so a site rendering with `clientRouter={false}` had a dead button. The
search dialog carries an accessible name. Table headers get
`text-wrap: balance`; `deck.css` moves to logical properties and gains a
`prefers-reduced-motion` guard for the hero animation, which it lacked because
it loads without `base.css`. The browser policy is now stated in CLAUDE.md:
Baseline, no legacy browsers, newly available features used natively.

## 0.14.6

The theme's base styles now reset `[hidden]`, so the attribute actually hides
themed elements whose component styles set a `display` value.

## 0.14.5

The deck QR code is 440px square rather than 480px. The canonical QR slide ---
`.centered`, the code with its caption, one line of text beneath --- stacked
10px taller than the slide's padded content area, which astromotion-check v0.26
(now measuring against the gutter rather than the canvas edge) reports on every
such slide.

## 0.14.4

The theme now depends on `@astrojs/mdx` 8. That version drops the bundled
`@astrojs/markdown-remark` astro 7.2 shipped alongside it, so a consumer that
calls `unified()` itself --- for a custom remark/rehype pipeline outside the
theme's own markdown config --- needs `@astrojs/markdown-remark` 7.3 or later as
a direct dependency to get a `unified` export at all. This theme already carries
that dependency directly, so sites that only use the theme's exported markdown
helpers need no changes.

The a11y checker's jsdom moved from 29 to 30. Its DOM parsing and `axe-core`
runs are otherwise unaffected; no `--at-` custom properties or check output
changed.

## 0.14.3

The deck hero scrim is now a PNG alpha ramp, a 1x256 image stretched over the
slide, replacing the opaque gradient under `multiply` that 0.14.2 introduced.
That gradient survived Ghostscript but not macOS Quartz: Preview, Safari and
Quick Look drew the raw export too bright and the compressed one as a
near-uniform darkening of the whole slide. An image with an alpha soft mask
renders the same under poppler, MuPDF, Ghostscript and Quartz, before and after
compression, so the `.hero` rule drops its `mix-blend-mode` and `isolation` and
astromotion's export needs no pdftocairo passes on its account. On screen the
slide is unchanged. The guide's `--at-deck-hero-scrim` entry now asks for an
image with an alpha channel and names translucent gradients and blend modes as
export hazards.

## 0.14.2

The deck hero scrim survives PDF export under Ghostscript alone. The translucent
black gradient is now an opaque grey one blended with `multiply`: the same
dimming arithmetic on screen (pixel-identical within rounding), but Chrome
writes it as an ordinary shading with a blend mode rather than a shading behind
a luminosity soft mask, which Ghostscript's pdfwrite hollows out. New
`--at-deck-hero-scrim` custom property to retint or restrength it; the guide
explains why an override must keep to opaque colours.

## 0.14.1

`unlisted` now reaches llms.txt. The layout prop already emitted
`<meta name="robots" content="noindex">` and marked the body
`data-pagefind-ignore="all"`, but a page carrying `unlisted: true` in its
frontmatter still turned up in `/llms.txt` and `/llms-full.txt`, body and
all --- so the one flag meant "hidden" in two indexes out of three. It now means
it in all three.

## 0.14.0

`FilterableCardGrid` items can carry an `image`, rendered above the title in the
same frame `Card` uses. Filtering is unchanged: an image contributes nothing a
query could match, so it is not searched, and `tags` remains the way to make an
item findable by something the card doesn't show.

The grid also takes `imageWidths`, `imageSizes` and `imageFormat`, as `Card`
does. Narrow the widths on a grid of many images --- every width is a build-time
encode per card.

## 0.13.3

`Card` gains a named `actions` slot for a control that isn't the card's link — a
copy button, a QR toggle. It renders as a badge in the card's top corner.

A linked card is normally one big `<a>`, which can't contain a button. Filling
the slot switches that card to a stretched link: the anchor shrinks to the title
and covers the card again through a `::after` overlay, so the card stays
clickable end to end while the action stays clickable in its corner. The link's
accessible name narrows to the title rather than every word on the card. Cards
that leave the slot empty are unchanged.

## 0.13.2

Sites without local icons no longer get a missing `src/icons` warning from
`astro-icon` 1.2. The theme still loads a consumer's local collection when the
directory exists; otherwise it supplies an empty packaged collection alongside
the Iconify icons used by the theme.

## 0.13.1

`astro-icon` now starts at 1.2.0. That release replaces its vulnerable
`extract-zip` dependency path and also requires Node 22.12 or newer; the theme
already requires Node 24, so consumers gain the security fix without a runtime
floor change here.

## 0.13.0

The theme no longer requires or auto-registers Svelte. Search and
`FilterableCardGrid` are now Astro components with small native browser scripts:
they server-render useful HTML first, progressively add interaction, survive
Astro view transitions without duplicate listeners, and no longer force every
consumer to install a UI framework it may not otherwise use. Imports move from
`.svelte` to `.astro` and must drop their `client:*` directive.

Three unused teaching-demo islands (`Countdown`, `FillInTheBlank`, and
`P5Sketch`) are removed along with p5 and the Svelte toolchain. The `svelte`
integration option is also removed; sites with their own Svelte components
register that integration themselves.

Deck route and generated-markup knowledge now lives in astromotion 0.22.0, where
it protects every deck consumer. The duplicate theme checker and `checkDecks`
option are removed. `@astrojs/markdown-satteri`, an unused direct dependency, is
removed as well.

## 0.9.4

Two follow-ups to 0.9.3's SVG passthrough.

`Card` and `Hero` no longer hand Astro `widths` or `sizes` for an SVG source. A
srcset is meaningless for art that scales losslessly, and Astro took each width
literally: a hero SVG shipped one byte-identical copy of itself per entry, seven
files for one 1.4 kB asset. Asking for no sizing costs two (the passthrough plus
the untransformed original Astro emits beside it) and no srcset. The `img` still
carries `width` and `height`, now read from the source's own metadata rather
than capped at the largest configured width.

The footer's acknowledgement logo also gets `width` and `height`. It has always
been an `ImageMetadata`, and the component was rendering `logo.src` while
dropping the dimensions sitting next to it. The dark band pins logo height in
CSS either way, so this changes nothing visible — it just stops the markup
throwing away what it's holding. Partnership logos stay as they are: they arrive
from branding packages as resolved `src` strings, with no dimensions to pass on.

## 0.9.3

`Card` and `Hero` pass an SVG source through unrasterised instead of forcing it
into the configured `imageFormat`. Astro 7 refuses to rasterise an SVG unless
the site sets `image.dangerouslyProcessSVG` and hands sharp arbitrary SVG, so
until now a vector hero or card image didn't degrade --- it failed the build,
with an error naming the asset but not the reason the theme had asked for the
impossible. Vector art was never a candidate for WebP anyway, so the source
format wins over the configured one, and a per-call `imageFormat` prop no longer
applies to an SVG.

Sites already working around this with `imageFormat: "svg"` can drop it, unless
they set it for some other reason: raster sources still honour the option.

## 0.9.2

`impact` slides can carry full-bleed artwork instead of the flat brand fill. The
shorthand `background: var(--at-primary)` splits into longhands, adding
`background-image: var(--at-deck-impact-bg-image, none)` sized like a `cover`
background. Set the custom property for a URL needing no bundler resolution, or
declare `background-image` on `.reveal section.impact` for an asset beside your
deck stylesheet --- the same two-form arrangement as astromotion's whiteboard
background, and for the same lightningcss reason. Nothing dims the image, so
legibility over the slide's white text is the caller's problem. Consumers that
set neither see no change.

## 0.9.0

Card and Hero take an `imageFormat` prop, defaulting to a new `imageFormat`
integration option, itself `"webp"`. A build-wide format is a build-wide
decision — the components sit three or four levels below the pages that use
them, so exposing it only as a prop would mean repeating it at every call site
and remembering it at every new one. It reaches them through a
`virtual:astro-theme-university/images` module, the same mechanism as the fonts
and llms.txt options.

The point is AVIF: roughly half the bytes of WebP at the same quality, but
around 8x slower to encode, so it only pays off on a build that caches image
transforms between runs. Consumers that don't set the option keep WebP and see
no change.

Both srcset ladders drop from four widths to three — Card `[320, 480, 640, 960]`
→ `[320, 640, 960]`, Hero `[768, 1280, 1920, 2560]` → `[768, 1536, 2560]`. The
dropped rungs sat close enough to their neighbours to be worth less than the
encode time and dist bytes they cost. Sites that want the old ladders can pass
`imageWidths` explicitly.

## 0.6.6

`parseLightDarkOklchTokens` now also reads the literal `oklch(L% C Hdeg / A%)`
form, not just the core's hue-inheriting `oklch(from var(--at-primary) …)`.
Brand layers pin their semantic tokens with literal values, so the 0.6.5 parser
silently matched nothing in `anu.css` — the exact file the export exists to let
brands verify. `OklchToken` gains an optional `hue` (undefined when inherited),
and `tokenContrast` prefers a token's own hue over the sampled fallback.

## 0.6.5

Muted body text now meets WCAG AA in light mode. `--at-text-muted` used a 56%
alpha in both modes; over a near-white surface that lands at 4.0–4.1:1, under
the 4.5:1 floor for body text, while the dark-mode pairing was already fine at
5.6–5.7:1. The light side moves to 62% (4.9–5.0:1 across all three surfaces) and
dark is left alone, so dark-mode hierarchy is unchanged.

This class of bug is invisible to browser-based scanners: **axe-core cannot
evaluate contrast on oklch colours**, so pointing pa11y or Lighthouse at a site
using this theme returns "needs further review" for every text element —
thousands of non-verdicts and no signal. The palette is therefore verified on
the token values themselves:

- new `astro-theme-university/contrast` export: `oklchToSrgb`, `compositeOver`,
  `relativeLuminance`, `contrastRatio`, `parseLightDarkOklchTokens`, and
  `tokenContrast`
- `contrast.test.ts` asserts every text token over every surface token, in both
  modes, sampled across the hue wheel (the neutral ramp inherits hue from each
  brand's `--at-primary`, so the guarantee has to hold for any brand)

Brand packages that pin their own semantic tokens (`anu.css`, `slop.css`) should
import these helpers and assert over their own values — the theme's defaults
being AA-clean says nothing about a brand layer that overrides them.

## 0.6.4

Markdown tables now render full-width, matching the deck stylesheet. The old
`table { display: block; overflow-x: auto }` rule bought horizontal scrolling
for wide tables (CSS ignores `overflow` on table boxes) at the cost of
shrink-wrapping every narrow one to its content. The two behaviours are split
across two elements instead: a new `rehypeTableWrap` plugin (also exported from
`astro-theme-university/markdown` for consumers running their own processor)
wraps each markdown table in a `.at-table-wrap` scroll container, and the table
itself goes back to `display: table` with `width: 100%`. Wide tables still
scroll in place on narrow screens; hand-authored tables outside a wrapper get
the same full-width defaults.

## 0.6.3

The post-build accessibility scan now runs across a pool of worker threads
instead of one page at a time. axe-core walks each page's DOM synchronously and
mutates globalThis to do it, so the old serial loop pinned a single core and a
site of any size spent minutes in the `astro:build:done` hook; each page now
runs in its own worker with its own JSDOM globals, cutting wall-clock roughly in
proportion to core count (≈5x on a many-core machine). No API change --- the
scan reports the same pages and violations, now sorted for stable output. The
per-page half ships as `a11y-worker.mjs` so git-dep consumers can spawn it
without a TypeScript-stripping step.

## 0.6.2

The post-build deck-structure check no longer warns when a site's decks are all
intentionally unpublished. Its "source decks exist but none built" tripwire
(which catches a broken deck route config) counted every `*.deck.*` file on
disk, frontmatter-blind, so a term's worth of `published: false` decks staged
ahead looked identical to a misconfiguration. `countSourceDecks` now reads
frontmatter and counts only decks expected to build — excluding
`published: false` — mirroring astromotion's own build-time rule (v0.14.0+ drops
unpublished decks from the production build). A genuinely misconfigured
_published_ deck still trips the warning; an all-dark site logs "Checked 0 decks
— none to build" instead.

## 0.6.0

BaseLayout now emits `@font-face` for every registered font, not just the theme
pair --- fonts a site registers via Astro's top-level `fonts` config were
previously dropped on theme-layout pages without warning.

- new `preloadFonts` integration option: cssVariables of registered fonts that
  BaseLayout should preload (default `["--font-public-sans"]`, the theme body
  font, matching previous behaviour)
- the fonts virtual module gains a `preloadFontVariables` export alongside
  `fontVariables`
- entries in an explicit `preloadFonts` list that match no registered font log a
  warning at config time

## 0.5.0

One name for the one-line blurb: `description` everywhere, matching what
astromotion decks and HTML `<meta name="description">` already call it.
**Breaking**: consumers using `summary` must rename.

- `ContentLayout`: the `summary` prop is now `description`
- `CardItem` / `matchCardItems` / `FilterableCardGrid`: item `summary` →
  `description`
- llms.txt generation no longer falls back to `summary:` frontmatter —
  `description:` is the only source for entry blurbs
- `scripts/extract-props.ts` now creates `docs/src/data/` before writing, so
  `pnpm test` passes on a fresh clone

## 0.4.0

The content rule now _bisects_ the brand mark rather than skimming its left edge
— the intended look, correcting 0.3.0:

- reinstated `--at-logo-offset-x`, now an **additive** nudge on top of the
  structural `−--at-content-inset` pull: the theme brings the logo's box-left
  onto the rule, and the token slides the mark a further per-brand amount so the
  rule passes through the mark's centre
- set it to the negative of the mark's centre as a percentage of the logo's
  rendered width (a crest centred 14% into a wide lockup → `-14%`; a square mark
  centred in its box → `-50%`); `0` leaves box-left on the rule
- 0.3.0 aligned the mark's left edge flush to the rule, which put the whole mark
  to the right of the line; this restores the bisecting overlap

## 0.3.0

Nav and footer brand logos now align to the content rule (the vertical accent
line down the left of the content column) through grid geometry rather than a
hand-tuned per-brand offset:

- `.at-nav-brand` and `.at-footer-band-logo` are pulled left by exactly one
  `--at-content-inset`, so a logo authored flush lands its left edge on the rule
- **removed** the `--at-logo-offset-x` token --- the alignment is now derived,
  not configured. **Breaking**: brands that set `--at-logo-offset-x` should
  instead author their logo artwork flush (painted bounding box to the viewBox
  edge, no built-in transparent margin); the theme supplies the surrounding
  clear-space through layout
- design-tokens docs rewritten to document the flush-logo convention

## 0.2.0

Typography overhaul — the theme's webfonts now actually load, and the weight
hierarchy is rebalanced:

- BaseLayout now emits `@font-face` rules (and a preload for the body font) for
  the theme fonts via Astro's `<Font>` component and a new
  `virtual:astro-theme-university/fonts` module. Previously the fonts were
  registered in config but never rendered, so every visitor fell back to system
  fonts (or a locally installed Public Sans)
- Public Sans is loaded as a variable font (`weights: ["100 900"]`), so every
  weight the styles use renders as designed rather than as synthetic bold
- weight hierarchy rebalanced: body text 400 (was a silently-ignored 300), h2–h6
  semibold 600 (was 700), h1 stays regular-weight at display size; nav
  brand/wordmark and sidebar section titles follow at 600
- subtle negative letter-spacing on h1 (−0.02em) and h2 (−0.01em)
- deck theme gets the same treatment: slide body 400, headings 600
- docs site passes `fontVariables: ["--font-public-sans"]` to astromotion so
  deck pages load the webfont too

## 0.1.0

Initial release. Extracted from the `astro-theme-anu` package (which continues
as a data-only branding companion on ANU GitLab) with the branding generalised:

- brand palette API: `--at-primary`, `--at-secondary`, `--at-tertiary` custom
  properties (plus derived hover/active variants and deck tint scales via CSS
  relative colour syntax); all semantic tokens and surface tints derive from the
  palette, so a brand CSS file that overrides the base colours re-themes the
  whole site and any decks
- neutral defaults: teal primary, text-wordmark nav brand when no `logo` prop is
  given, no default favicon, and a footer that renders only the data it's given
  (`legalLinks`, `partnerships`, `meta`, and the new `acknowledgement` prop
  replace the removed `institutional` / `showAcknowledgement` flags and their
  baked-in defaults)
- no bundled institutional assets; branding packages supply logos and footer
  data as props
