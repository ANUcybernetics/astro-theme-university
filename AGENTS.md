# astro-theme-university

Astro 7 theme package for university-style static sites. Interactive theme
controls are progressively enhanced native browser APIs; never introduce a
client-framework runtime, because consumers would inherit it.

**Browser support:** Baseline 2025. Newer features only as progressive
enhancement: the page must work without them.

The package lives at the **repo root** (astromotion-style layout); `docs/` is
the documentation site. `examples/base` is deliberately not a workspace member:
`tests/examples.test.ts` copies it to a temp dir and rewrites the theme dep to
`file:` the repo root, so it must resolve the theme as a fresh consumer would.

This repo must stay free of institutional trademarks: no logos, lockups, crests,
legal identifiers, official acknowledgement text, or institution-specific
defaults. Branding is data supplied by consumers.

## Brand architecture

The re-branding API is the palette in `styles/palette.css`, which its header
comment documents. `styles/tokens.css` and `styles/deck.css` both import it, so
deck.css still works on its own. Brand CSS imported after theme CSS re-themes
both site and decks.

Components take branding as props: `logo`/`logoDark`/`favicon` have no defaults
(Nav falls back to a text wordmark), and Footer renders only the data it is
given (`legalLinks`, `partnerships`, `meta`, `acknowledgement`).

## EmDash adapter

`emdash/` adapts the theme to [EmDash](https://emdashcms.com) CMS sites (see
`docs/src/content/docs/guides/emdash.mdx`). `emdash` is an optional peer:
nothing outside `emdash/` may import it, and changes for EmDash must stay
additive for static sites. A block type's `action_id`s are stored in saved
content, so renaming one is breaking.

## Commands

- `pnpm test` --- every vitest suite, including the slow fresh-consumer example
  builds; `pnpm test:examples` narrows to `tests/`
- `pnpm typecheck` --- `tsconfig.typecheck.json` plus the docs `astro check`
- `pnpm dev` / `pnpm build` --- docs site
- `scripts/release.sh <patch|minor|major|x.y.z> [reason]`

## Conventions

- semver on 0.x: breaking change = minor bump, fix = patch
- consumers pin exact tags:
  `git+https://github.com/ANUcybernetics/astro-theme-university.git#vX.Y.Z`
- CSS in `@layer at.tokens / at.base / at.components`; `--at-` prefix for all
  custom properties
- post-build work goes in `postBuild` in `index.ts`, which `lastBuildDone` runs
  as the last `astro:build:done` hook; the theme integration itself has no
  `astro:build:done`, which would run before integrations listed after it
- deck route injection and generated-markup checks belong to astromotion; the
  theme owns only the shared deck stylesheet
- never import astromotion or declare it as a dependency or peer: sites pass the
  module in as `decks: { astromotion }`, typed structurally in `index.ts`. A
  git-hosted package under the theme in a consumer's lockfile can fail pnpm's
  `blockExoticSubdeps` check
