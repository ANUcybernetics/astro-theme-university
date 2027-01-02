import type { AstroIntegration } from "astro";
import { test } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

export const fsTest = test.extend<{ tmpDir: string }>({
  // eslint-disable-next-line no-empty-pattern -- vitest fixtures require a destructured first arg
  tmpDir: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), "theme-test-"));
    await use(dir);
    await rm(dir, { recursive: true });
  },
});

type Hooks = AstroIntegration["hooks"];
interface HookParamMap {
  "astro:config:setup": Parameters<NonNullable<Hooks["astro:config:setup"]>>[0];
  "astro:build:done": Parameters<NonNullable<Hooks["astro:build:done"]>>[0];
}

/**
 * Astro's hook parameters carry dozens of fields (a full AstroConfig, route
 * tables, ...) that the theme never reads, so tests supply only the ones it
 * does and this types the result as the real parameter for the named hook.
 */
export function hookParams<K extends keyof HookParamMap>(
  partial: object,
  _hook: K,
): HookParamMap[K] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a partial stub of Astro's huge hook params; building every field would just be noise
  return partial as HookParamMap[K];
}

const STUBBED_OUT = new Set(["@astrojs/mdx", "astro-icon", "astromotion"]);
const runs = (integration: AstroIntegration) => !STUBBED_OUT.has(integration.name);

const quietLogger = { info: () => {}, warn: () => {}, error: () => {} };

/**
 * Runs `astro:config:setup` and then `astro:build:done` over `integrations`
 * the way Astro does, for a build of `pages`: setup walks a list that grows as `updateConfig` appends
 * integrations, and build:done runs in the final list's order. Config keys
 * other than `integrations` passed to `updateConfig` are ignored, and so are
 * the hooks of the other packages' integrations the theme appends (mdx,
 * astro-icon, astromotion), which need more of Astro than this stubs.
 */
export async function runBuildHooks(
  integrations: AstroIntegration[],
  config: object,
  dir: URL,
  pages: { pathname: string }[] = [],
): Promise<AstroIntegration[]> {
  const list = [...integrations];
  for (let i = 0; i < list.length; i++) {
    if (!runs(list[i])) continue;
    await list[i].hooks["astro:config:setup"]?.(
      hookParams(
        {
          config: { ...config, integrations: list },
          updateConfig: (cfg: { integrations?: AstroIntegration[] }) => {
            list.push(...(cfg.integrations ?? []));
          },
          injectRoute: () => {},
          injectScript: () => {},
          logger: quietLogger,
        },
        "astro:config:setup",
      ),
    );
  }
  for (const integration of list.filter(runs)) {
    await integration.hooks["astro:build:done"]?.(
      hookParams({ dir, pages, logger: quietLogger }, "astro:build:done"),
    );
  }
  return list;
}
