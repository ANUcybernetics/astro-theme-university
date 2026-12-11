#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(new URL("../package.json", import.meta.url));
const iconsJsonPath = require.resolve("@iconify-json/iconoir/icons.json");
const data = JSON.parse(readFileSync(iconsJsonPath, "utf-8"));

const names = Object.keys(data.icons ?? {});
const filter = (process.argv[2] ?? "").toLowerCase();

const matches = filter ? names.filter((n) => n.toLowerCase().includes(filter)) : names;

if (matches.length > 0) console.log(matches.toSorted().join("\n"));
