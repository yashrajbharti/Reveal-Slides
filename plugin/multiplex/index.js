var http        = require('http');
var express     = require('express');
var fs          = require('fs');
var path        = require('path');
var { Server }  = require('socket.io');
var crypto      = require('crypto');

var app         = express();
var staticDir   = express.static;
var server      = http.createServer(app);

var io = new Server(server);

var opts = {
	port: process.env.PORT || 1948,
	baseDir: path.resolve(__dirname, '../..')
};

io.on( 'connection', function( socket ) {
	socket.on('multiplex-statechanged', function(data) {
		if (!data || typeof data.secret !== 'string' || data.secret === '' || typeof data.socketId !== 'string') return;
		var expected = Buffer.from(createHash(data.secret), 'utf8');
		var provided = Buffer.from(data.socketId, 'utf8');
		if (expected.length === provided.length && crypto.timingSafeEqual(expected, provided)) {
			data.secret = null;
			socket.broadcast.emit(data.socketId, data);
		}
	});
});

[ 'css', 'js', 'plugin', 'lib' ].forEach(function(dir) {
	app.use('/' + dir, staticDir(path.join(opts.baseDir, dir)));
});

app.get("/", function(req, res) {
	res.writeHead(200, {'Content-Type': 'text/html'});

	var stream = fs.createReadStream(path.join(opts.baseDir, 'index.html'));
	stream.on('error', function() {
		res.write('<style>body{font-family: sans-serif;}</style><h2>reveal.js multiplex server.</h2><a href="/token">Generate token</a>');
		res.end();
	});
	stream.on('readable', function() {
		stream.pipe(res);
	});
});

app.get("/token", function(req, res) {
	var secret = crypto.randomBytes(16).toString('hex');
	res.send({secret: secret, socketId: createHash(secret)});
});

var createHash = function(secret) {
	return crypto.createHash('sha256').update(String(secret)).digest('hex');
};

// Actually listen
server.listen( opts.port || null );

var brown = '\033[33m',
	green = '\033[32m',
	reset = '\033[0m';

console.log( brown + "reveal.js:" + reset + " Multiplex running on port " + green + opts.port + reset );