# astro-theme-university

> An Astro 7 theme package for university-style static sites, with progressively
> enhanced native controls and no client-framework dependency.

astro-theme-university provides layouts, components, and styles for building
institutional websites. It ships neutral defaults (a teal primary colour, text
wordmark navigation) and is re-branded by overriding a small set of CSS custom
properties and passing branding data as props. It uses Astro's content
collections, pure CSS with custom properties (no Tailwind), and optional
astromotion integration for lecture slide decks.

Key concepts:

- **BaseLayout** wraps every page with navigation, footer, and theme support
- **ContentLayout** extends BaseLayout with a title, optional hero image, and
  lead text
- **Hero** and **Card** components accept imported images (`ImageMetadata`) for
  pipeline optimisation, or remote images
- all CSS custom properties use the `--at-` prefix; semantic tokens derive from
  the `--at-primary` brand colour via relative colour syntax (info colours from
  `--at-tertiary`), so overriding the palette re-brands the theme
- the colour scheme follows the reader's system setting by default, with a
  toggle in the footer; dark mode uses `[data-theme="dark"]`
