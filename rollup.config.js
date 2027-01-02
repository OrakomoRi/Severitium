import { glob } from 'glob';
import terser from '@rollup/plugin-terser';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function globImport() {
	return {
		name: 'glob-import',
		resolveId(id, importer) {
			if (id.includes('*')) {
				return { id, external: false };
			}
		},
		load(id) {
			if (!id.includes('*')) return;

			const pattern = id.startsWith('./')
				? path.join(__dirname, 'src', id.slice(2))
				: id;

			const toPosix = (p) => path.resolve(p).replace(/\\/g, '/');
			const stripExt = (p) => p.replace(/\.(js|ts)$/, '');

			const files = glob.sync(pattern, { windowsPathsNoEscape: true })
				.filter(f => f.endsWith('.js'))
				.map(toPosix)
				.sort((a, b) => {
					const ka = stripExt(a);
					const kb = stripExt(b);
					return ka < kb ? -1 : ka > kb ? 1 : 0;
				});

			const imports = files.map(f => `import '${f}';`);

			return imports.join('\n');
		}
	};
}

const sharedPlugins = [
	globImport(),
	terser({ format: { comments: false } }),
];

const loaderConfig = {
	input: 'src/loader.js',
	output: {
		file: 'dist/loader.min.js',
		format: 'iife',
		name: 'SeveritiumLoader',
	},
	plugins: sharedPlugins,
};

const modulesConfig = {
	input: 'src/modules.js',
	output: {
		file: 'dist/script.release.min.js',
		format: 'iife',
		name: 'SeveritiumModules',
	},
	plugins: sharedPlugins,
};

export default [loaderConfig, modulesConfig];
