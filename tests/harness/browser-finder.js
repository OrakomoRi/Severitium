import fs from 'node:fs';
import path from 'node:path';

function isExecutableFile(filePath) {
	try {
		const stat = fs.statSync(filePath);
		if (!stat.isFile()) return false;
		if (process.platform !== 'win32') {
			fs.accessSync(filePath, fs.constants.X_OK);
		}
		return true;
	} catch {
		return false;
	}
}

function findInPath(executableNames, env) {
	const pathValue = env.PATH || '';
	const dirs = pathValue.split(path.delimiter).filter(Boolean);
	for (const dir of dirs) {
		for (const name of executableNames) {
			const candidate = path.join(dir, name);
			if (isExecutableFile(candidate)) return candidate;
		}
	}
	return null;
}

/**
 * Locate a Chromium-based browser executable across platforms without hardcoding
 * local user directories or drive letters.
 *
 * @param {string | null} [explicitPath]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string}
 */
export function findBrowserExecutable(explicitPath = null, env = process.env) {
	const direct = explicitPath || env.SEVERITIUM_TEST_BROWSER || env.CHROME_PATH || null;
	if (direct) {
		const resolved = path.resolve(direct);
		if (isExecutableFile(resolved)) return resolved;
		throw new Error(`Configured browser executable does not exist or is not runnable: ${resolved}`);
	}

	const candidates = [];

	if (process.platform === 'win32') {
		const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
		const relativePaths = [
			['Google', 'Chrome', 'Application', 'chrome.exe'],
			['Google', 'Chrome Beta', 'Application', 'chrome.exe'],
			['Google', 'Chrome Dev', 'Application', 'chrome.exe'],
			['Chromium', 'Application', 'chrome.exe'],
			['Microsoft', 'Edge', 'Application', 'msedge.exe'],
			['BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'],
		];
		for (const root of roots) {
			for (const segments of relativePaths) {
				candidates.push(path.join(root, ...segments));
			}
		}
		for (const candidate of candidates) {
			if (isExecutableFile(candidate)) return candidate;
		}
		const fromPath = findInPath(['chrome.exe', 'chromium.exe', 'msedge.exe', 'brave.exe'], env);
		if (fromPath) return fromPath;
	} else if (process.platform === 'darwin') {
		candidates.push(
			'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
			'/Applications/Chromium.app/Contents/MacOS/Chromium',
			'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
			'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
		);
		for (const candidate of candidates) {
			if (isExecutableFile(candidate)) return candidate;
		}
		const fromPath = findInPath(['google-chrome', 'chromium', 'microsoft-edge', 'brave-browser'], env);
		if (fromPath) return fromPath;
	} else {
		const fromPath = findInPath([
			'google-chrome',
			'google-chrome-stable',
			'chromium',
			'chromium-browser',
			'microsoft-edge',
			'brave-browser',
		], env);
		if (fromPath) return fromPath;
	}

	throw new Error(
		'No Chromium-based browser executable found. Pass --browser=<path> or set SEVERITIUM_TEST_BROWSER.',
	);
}
