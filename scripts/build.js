'use strict';

const fs = require('fs');
const path = require('path');
const sass = require('sass');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function getBanner() {
	const now = new Date();
	const pad = (n) => String(n).padStart(2, '0');
	const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}, ${pad(now.getHours())}:${pad(now.getMinutes())}`;
	return (
		'/*!\n' +
		` * reveal.js ${pkg.version} (${stamp})\n` +
		' * http://revealjs.com\n' +
		' * MIT licensed\n' +
		' *\n' +
		' * Copyright (C) 2020 Hakim El Hattab, http://hakim.se\n' +
		' */'
	);
}

async function buildCss() {
	const coreScss = path.join(ROOT, 'css', 'reveal.scss');
	const coreCss = path.join(ROOT, 'css', 'reveal.css');
	const coreMinCss = path.join(ROOT, 'css', 'reveal.min.css');

	const coreResult = sass.compile(coreScss, {
		style: 'expanded',
		sourceMap: false,
		silenceDeprecations: ['import']
	});
	fs.writeFileSync(coreCss, coreResult.css + '\n');

	const minifiedCore = await esbuild.transform(coreResult.css, {
		loader: 'css',
		minify: true
	});
	fs.writeFileSync(coreMinCss, minifiedCore.code);

	const themeSourceDir = path.join(ROOT, 'css', 'theme', 'source');
	const themeOutDir = path.join(ROOT, 'css', 'theme');
	const themeFiles = fs
		.readdirSync(themeSourceDir)
		.filter((file) => file.endsWith('.scss') || file.endsWith('.sass'));

	for (const file of themeFiles) {
		const srcPath = path.join(themeSourceDir, file);
		const outName = file.replace(/\.(scss|sass)$/, '.css');
		const outPath = path.join(themeOutDir, outName);
		const compiled = sass.compile(srcPath, {
			style: 'expanded',
			sourceMap: false,
			silenceDeprecations: ['import']
		});
		fs.writeFileSync(outPath, compiled.css + '\n');
	}

	console.log(`Built core CSS and ${themeFiles.length} theme stylesheets.`);
}

async function buildJs() {
	const srcPath = path.join(ROOT, 'js', 'reveal.js');
	const destPath = path.join(ROOT, 'js', 'reveal.min.js');
	const source = fs.readFileSync(srcPath, 'utf8');

	const result = await esbuild.transform(source, {
		loader: 'js',
		minify: true,
		banner: getBanner()
	});
	fs.writeFileSync(destPath, result.code);
	console.log('Built js/reveal.min.js.');
}

async function main() {
	const args = new Set(process.argv.slice(2));
	const cssOnly = args.has('--css');
	const jsOnly = args.has('--js');

	if (cssOnly || !jsOnly) {
		await buildCss();
	}
	if (jsOnly || !cssOnly) {
		await buildJs();
	}
}

if (require.main === module) {
	main().catch((err) => {
		console.error(err);
		process.exit(1);
	});
}

module.exports = { buildCss, buildJs };
