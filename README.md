# astro-theme-university

An Astro 7 theme package for university-style sites. It has layouts,
progressively enhanced components, content helpers, post-build checks
(accessibility and broken links), Pagefind search, and a Reveal.js deck theme
for [astromotion](https://github.com/ANUcybernetics/astromotion) slide decks. It
builds static sites and also styles [EmDash](#emdash-sites) CMS sites.

**Documentation:** <https://anucybernetics.github.io/astro-theme-university/>

## Setup

The fastest route is to copy the starter in `examples/base`, a complete site
with the theme wired up and a GitHub Pages deploy workflow:

```bash
git clone https://github.com/ANUcybernetics/astro-theme-university.git
cp -r astro-theme-university/examples/base my-site
cd my-site && pnpm install && pnpm dev
```

To add the theme to an existing Astro project instead, install it from its
latest
[release tag](https://github.com/ANUcybernetics/astro-theme-university/tags) (it
isn't published to npm):

```bash
pnpm add "git+https://github.com/ANUcybernetics/astro-theme-university.git#vX.Y.Z"
```

## Usage

A minimal site:

```ts
// astro.config.ts
import { defineConfig } from "astro/config";
import universityTheme from "astro-theme-university";

export default defineConfig({
  integrations: [universityTheme({ name: "My Site" })],
});
```

```astro
---
import BaseLayout from "astro-theme-university/layouts/BaseLayout.astro";
---

<BaseLayout title="Home" name="My Site">
  <p>Hello.</p>
</BaseLayout>
```

The
[installation guide](https://anucybernetics.github.io/astro-theme-university/docs/getting-started/installation/)
covers the peer dependencies and project setup in full.

## Branding

The theme is deliberately institutional in feel. It has a sticky nav with logo
or text wordmark, hero banners, and a footer with legal links, partnership band
and acknowledgement section, but no institution's branding. You supply a brand
in two parts:

- **colours**: override `--at-primary` from a CSS file imported after the theme
  styles. Every semantic token (links, headings, table headers, surface tints,
  the deck tint scales) derives from it via CSS relative colour syntax, so one
  custom property re-themes the whole site and any decks; `--at-tertiary`
  colours info callouts and `--at-secondary` feeds the deck tint scales.
- **logos and footer data**: pass `logo`, `logoDark`, `favicon`, `legalLinks`,
  `partnerships`, `meta`, and `acknowledgement` to `BaseLayout`. Keep them in
  one object and spread it: `<BaseLayout {...myBranding} title={title}>`.

An institution typically packages both halves as a small **brand package** (a
stylesheet plus a branding object) that sites install alongside the theme; the
docs'
[brand packages guide](https://anucybernetics.github.io/astro-theme-university/docs/guides/brand-packages/)
walks through building one. Course websites add
[astro-course-university](https://github.com/ANUcybernetics/astro-course-university)
for the content model and build-time validation.

## EmDash sites

The same look and branding work in sites run by [EmDash](https://emdashcms.com),
the Astro-based CMS. The
[`astro-theme-university/emdash` subpath adds a layout and block types](https://anucybernetics.github.io/astro-theme-university/docs/guides/emdash/)
for them.

## Development

pnpm workspace: the package lives at the repo root, and `docs/` (the
documentation site) is a workspace member. `examples/base` is a fresh-consumer
fixture installed on its own by the tests.

```bash
pnpm install
pnpm test          # every suite, including the fresh-consumer example builds
pnpm test:examples # only the suites in tests/, which include those builds
pnpm typecheck     # integration surface + docs astro check
pnpm dev           # docs site
```

The docs site deploys to GitHub Pages from `main`
(`.github/workflows/docs.yml`).

To release, run `scripts/release.sh <patch|minor|major|x.y.z> [reason]`, which
tags `vX.Y.Z` and pushes. Consumers pin exact release tags.

## Licence

MIT
