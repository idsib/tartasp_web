/**
 * PWA icon generator.
 *
 * One source SVG, rasterised to every size the manifest needs, including the
 * `maskable` variants (subject inset by 12% on each side so Android's circular
 * mask never clips it).
 *
 * Run: node scripts/generate-pwa-icons.mjs
 */
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, '..');
const outDir = join(projectRoot, 'static', 'icons');
mkdirSync(outDir, { recursive: true });

const source = readFileSync(join(outDir, 'icon.svg'), 'utf8');

const sizes = [
	{ file: 'icon-192.png', size: 192, inset: 0 },
	{ file: 'icon-512.png', size: 512, inset: 0 },
	{ file: 'icon-maskable-192.png', size: 192, inset: 0.12 },
	{ file: 'icon-maskable-512.png', size: 512, inset: 0.12 }
];

for (const { file, size, inset } of sizes) {
	// Inset by wrapping the glyph in a scaled group, so the drawable stays
	// within the safe zone instead of being cropped.
	const svg = inset
		? source.replace(
				/<g id="glyph">/,
				`<g id="glyph" transform="translate(${size * inset} ${size * inset}) scale(${1 - inset * 2})">`
			)
		: source;

	const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: size } });
	const png = resvg.render().asPng();
	writeFileSync(join(outDir, file), png);
	console.log(`✓ ${file} (${size}x${size}${inset ? ', maskable' : ''})`);
}

console.log('PWA icons generated.');
