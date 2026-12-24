'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { createServer, resolveSafePath } = require('./serve');

const ROOT = path.resolve(__dirname, '..');

function request(port, reqPath) {
	return new Promise((resolve, reject) => {
		const req = http.get({ host: '127.0.0.1', port, path: reqPath }, (res) => {
			const chunks = [];
			res.on('data', (chunk) => chunks.push(chunk));
			res.on('end', () => {
				resolve({
					statusCode: res.statusCode,
					headers: res.headers,
					body: Buffer.concat(chunks)
				});
			});
		});
		req.on('error', reject);
	});
}

function testJavaScriptSyntax() {
	const files = [
		'js/reveal.js',
		'scripts/build.js',
		'scripts/serve.js',
		'scripts/test.js',
		'plugin/multiplex/index.js',
		'plugin/notes-server/index.js'
	];

	for (const relPath of files) {
		const fullPath = path.join(ROOT, relPath);
		const code = fs.readFileSync(fullPath, 'utf8');
		new vm.Script(code, { filename: relPath });
	}
	console.log(`PASS: Syntax valid for ${files.length} JS files.`);
}

function testResolveSafePath() {
	assert.strictEqual(resolveSafePath(ROOT, '/'), ROOT);
	assert.strictEqual(resolveSafePath(ROOT, '/index.html'), path.join(ROOT, 'index.html'));
	assert.strictEqual(resolveSafePath(ROOT, '/js/reveal.js'), path.join(ROOT, 'js', 'reveal.js'));
	assert.strictEqual(resolveSafePath(ROOT, '/..%2F..%2Fetc%2Fpasswd'), null);
	assert.strictEqual(resolveSafePath(ROOT, '/%00index.html'), null);
	console.log('PASS: Path traversal and null-byte protection verified.');
}

function testIndexAssets() {
	const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
	const localRefs = [
		'css/reset.css',
		'css/reveal.css',
		'css/theme/blood.css',
		'lib/css/zenburn.css',
		'css/print/pdf.css',
		'css/print/paper.css',
		'js/reveal.js',
		'plugin/markdown/marked.js',
		'plugin/markdown/markdown.js',
		'plugin/highlight/highlight.js',
		'plugin/notes/notes.js',
		'img/1.jpg',
		'img/2.jpg',
		'img/3.jpg',
		'img/4.jpg',
		'img/5.jpg',
		'img/6.jpg',
		'img/7.jpg'
	];

	for (const ref of localRefs) {
		assert(html.includes(ref), `Expected index.html to reference ${ref}`);
		assert(fs.existsSync(path.join(ROOT, ref)), `Missing referenced asset: ${ref}`);
	}
	console.log(`PASS: All ${localRefs.length} local presentation assets verified.`);
}

async function testStaticServer() {
	const server = createServer(ROOT);
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address();

	try {
		const home = await request(port, '/');
		assert.strictEqual(home.statusCode, 200);
		assert(home.headers['content-type'].includes('text/html'));
		assert(home.body.toString('utf8').includes('class="reveal"'));

		const revealJs = await request(port, '/js/reveal.js');
		assert.strictEqual(revealJs.statusCode, 200);
		assert(revealJs.headers['content-type'].includes('javascript'));

		const img = await request(port, '/img/1.jpg');
		assert.strictEqual(img.statusCode, 200);
		assert.strictEqual(img.headers['content-type'], 'image/jpeg');

		const traversal = await request(port, '/..%2F..%2Fetc%2Fpasswd');
		assert.strictEqual(traversal.statusCode, 403, `Expected traversal to return 403, got ${traversal.statusCode}`);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
	console.log('PASS: Static server and path-traversal protection verified.');
}

async function main() {
	testJavaScriptSyntax();
	testResolveSafePath();
	testIndexAssets();
	await testStaticServer();
	console.log('All tests passed.');
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
