'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
	'.css': 'text/css; charset=utf-8',
	'.eot': 'application/vnd.ms-fontobject',
	'.gif': 'image/gif',
	'.html': 'text/html; charset=utf-8',
	'.ico': 'image/x-icon',
	'.jpeg': 'image/jpeg',
	'.jpg': 'image/jpeg',
	'.js': 'application/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.md': 'text/markdown; charset=utf-8',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.ttf': 'font/ttf',
	'.txt': 'text/plain; charset=utf-8',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2'
};

function resolveSafePath(rootDir, requestUrl) {
	let pathname;
	try {
		pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
	} catch {
		return null;
	}

	if (pathname.includes('\0') || pathname.split(/[\\/]/).includes('..')) {
		return null;
	}

	const candidate = path.resolve(rootDir, '.' + (pathname.startsWith('/') ? pathname : '/' + pathname));
	const relative = path.relative(rootDir, candidate);

	if (relative.startsWith('..') || path.isAbsolute(relative)) {
		return null;
	}

	return candidate;
}

function createServer(rootDir = ROOT) {
	const resolvedRoot = path.resolve(rootDir);

	return http.createServer((req, res) => {
		if (req.method !== 'GET' && req.method !== 'HEAD') {
			res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
			res.end('Method Not Allowed');
			return;
		}

		let filePath = resolveSafePath(resolvedRoot, req.url || '/');
		if (!filePath) {
			res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
			res.end('Forbidden');
			return;
		}

		fs.stat(filePath, (err, stats) => {
			if (err) {
				res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
				res.end('Not Found');
				return;
			}

			if (stats.isDirectory()) {
				filePath = path.join(filePath, 'index.html');
			}

			fs.stat(filePath, (fileErr, fileStats) => {
				if (fileErr || !fileStats.isFile()) {
					res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
					res.end('Not Found');
					return;
				}

				const ext = path.extname(filePath).toLowerCase();
				const contentType = MIME_TYPES[ext] || 'application/octet-stream';

				res.writeHead(200, {
					'Content-Type': contentType,
					'Content-Length': fileStats.size,
					'X-Content-Type-Options': 'nosniff'
				});

				if (req.method === 'HEAD') {
					res.end();
					return;
				}

				const stream = fs.createReadStream(filePath);
				stream.on('error', () => {
					if (!res.headersSent) {
						res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
					}
					res.end('Internal Server Error');
				});
				stream.pipe(res);
			});
		});
	});
}

function parsePort() {
	const portFlagIndex = process.argv.indexOf('--port');
	if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
		return Number(process.argv[portFlagIndex + 1]);
	}
	return Number(process.env.PORT) || 8000;
}

if (require.main === module) {
	const port = parsePort();
	const host = process.env.HOST || '127.0.0.1';
	const server = createServer(ROOT);
	server.listen(port, host, () => {
		console.log(`Reveal-Slides server running at http://${host}:${port}`);
	});
}

module.exports = { createServer, resolveSafePath };
