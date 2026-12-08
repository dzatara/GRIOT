#!/usr/bin/env node
/**
 * Reads design/tokens.json and emits a typed module.
 *
 * The `as const` object keeps key names literal while widening colour *values* to
 * string, or light and dark become mutually unassignable types and every theme
 * lookup fails to compile.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const tokenPath = path.join(root, 'design/tokens.json');
const outPath = path.join(root, 'src/ui/tokens.generated.ts');

const tokens = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));

const source = `// AUTO-GENERATED from design/tokens.json by scripts/gen-tokens.mjs.
// Do not edit by hand: change design/tokens.json and run \`npm run tokens\`.

export const tokens = ${JSON.stringify(tokens, null, 2)} as const;

export type Tokens = typeof tokens;
export type ColorScheme = keyof typeof tokens.color;
export type ThemeColor = { [K in keyof typeof tokens.color.light]: string };
`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, source);
console.log(`wrote ${path.relative(root, outPath)}`);
