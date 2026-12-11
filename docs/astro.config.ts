import { defineConfig } from "astro/config";
import universityTheme from "astro-theme-university";

export default defineConfig({
  compressHTML: true,
  site: process.env.SITE_URL,
  base: process.env.BASE_PATH,
  integrations: [
    universityTheme({
      llmsTxt: true,
      decks: true,
    }),
  ],
});
