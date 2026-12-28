'use strict';

const fs = require('fs');
const path = require('path');
const csso = require('csso');
const postcss = require('postcss');
const autoprefixer = require('autoprefixer');

const BROWSERS = [
	'> 0.3%',
	'Chrome >= 125',
	'Edge >= 125',
	'Safari >= 17.2',
	'Firefox >= 121',
	'Opera >= 111',
	'OperaMobile >= 83',
	'Android >= 125',
	'ChromeAndroid >= 125',
	'FirefoxAndroid >= 123',
	'ios_saf >= 17.2',
	'Samsung >= 27',
];

const ROOT = path.join(__dirname, '..', '..');
const OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(ROOT, 'dist');

const BASE_DIRS = ['src/libs', 'src/core', 'src/utils'];
const MODULES_DIR = 'src/modules';
const MODULE_FIRST_DIRS = ['General'];
const MODULE_LAST_DIRS = ['_easter-eggs'];
const EXCLUDE_SUBDIR = '_variables';

function collectCSS(dirPath, excludeDir) {
	const files = [];
	if (!fs.existsSync(dirPath)) return files;

	function walk(dir) {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const fullPath = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				if (excludeDir && entry.name === excludeDir) continue;
				walk(fullPath);
			} else if (entry.isFile() && entry.name.endsWith('.css') && !entry.name.endsWith('.min.css')) {
				files.push(fullPath);
			}
		}
	}

	walk(dirPath);
	return files;
}

function getModuleSortBucket(relPath) {
	const topDir = relPath.split('/')[0];
	if (MODULE_FIRST_DIRS.includes(topDir)) return 0;
	if (MODULE_LAST_DIRS.includes(topDir)) return 2;
	return 1;
}

function sortModuleCSS(paths) {
	const modulesRoot = path.join(ROOT, MODULES_DIR);
	return paths.sort((a, b) => {
		const relA = path.relative(modulesRoot, a).replace(/\\/g, '/');
		const relB = path.relative(modulesRoot, b).replace(/\\/g, '/');
		const bucketDiff = getModuleSortBucket(relA) - getModuleSortBucket(relB);
		if (bucketDiff !== 0) return bucketDiff;
		if (relA < relB) return -1;
		if (relA > relB) return 1;
		return 0;
	});
}

async function main() {
	console.log('Building CSS...');

	fs.mkdirSync(OUTPUT_DIR, { recursive: true });

	const basePaths = BASE_DIRS
		.flatMap(dir => collectCSS(path.join(ROOT, dir)))
		.sort();

	const modulePaths = sortModuleCSS(
		collectCSS(path.join(ROOT, MODULES_DIR), EXCLUDE_SUBDIR)
	);

	const combined = [...basePaths, ...modulePaths]
		.map(f => fs.readFileSync(f, 'utf8'))
		.join('\n');

	const prefixed = await postcss([
		autoprefixer({ overrideBrowserslist: BROWSERS }),
	]).process(combined, { from: undefined });

	const outCSS = path.join(OUTPUT_DIR, 'style.release.css');
	const outMin = path.join(OUTPUT_DIR, 'style.release.min.css');

	fs.writeFileSync(outCSS, prefixed.css, 'utf8');
	console.log(`Written: ${path.relative(ROOT, outCSS)}`);

	const minified = csso.minify(prefixed.css).css;
	fs.writeFileSync(outMin, minified, 'utf8');
	console.log(`Written: ${path.relative(ROOT, outMin)}`);

	console.log('CSS build complete.');
}

main().catch(err => {
	console.error('Error:', err.message);
	process.exit(1);
});
