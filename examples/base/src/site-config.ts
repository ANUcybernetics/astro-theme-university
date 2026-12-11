import { defineSiteConfig } from "astro-theme-university/types";
import favicon from "./assets/images/favicon.svg";

export const siteConfig = defineSiteConfig({
  name: "Example University",

  // Replace with your own. `logo` / `logoDark` (imported images) swap the
  // text wordmark in the nav for an image; see the theme's Nav docs.
  favicon,

  // Nav bar links. Omit or leave empty for a nav with only the brand and search.
  links: [
    { text: "Home", href: "/" },
    { text: "About", href: "/about/" },
  ],

  // SPDX identifier for the licence footer badge. Supported:
  // "CC-BY-4.0", "CC-BY-SA-4.0", "CC-BY-NC-4.0", "CC-BY-NC-SA-4.0",
  // "CC-BY-ND-4.0", "CC-BY-NC-ND-4.0".
  // Remove this line to hide the licence.
  licence: "CC-BY-4.0",

  // All footer sections below are optional — delete any you don't need.

  // contact: {
  //   description: "School of Examples",
  //   address: "Canberra ACT 2601",
  //   email: "enquiries@example.edu",
  //   phone: "+61 2 6100 0000",
  // },

  // socials: [
  //   { platform: "linkedin", url: "https://www.linkedin.com/school/example" },
  //   { platform: "youtube", url: "https://www.youtube.com/@example" },
  // ],
});
