#!/usr/bin/env node
/* Behavioral check for status.js RPC payloads (no router / LuCI install needed). */
'use strict';
const fs = require('fs');
const path = require('path');

const statusJs = path.join(__dirname, '..', 'luci-app-nx2-zeldanotes',
	'htdocs', 'luci-static', 'resources', 'view', 'nx2-zeldanotes', 'status.js');
const src = fs.readFileSync(statusJs, 'utf8');

const calls = [];
const rpc = {
	declare(opts) {
		return function(...args) {
			const params = {};
			if (Array.isArray(opts.params)) {
				for (let i = 0; i < opts.params.length; i++)
					params[opts.params[i]] = args[i];
			} else if (opts.params && typeof opts.params === 'object') {
				const o = args[0] || {};
				for (const k of Object.keys(opts.params))
					if (k in o) params[k] = o[k];
			}
			if (!opts.expect || !('' in opts.expect))
				throw new Error('missing expect guard on ' + opts.method);
			calls.push({ object: opts.object, method: opts.method, params });
			return Promise.resolve({ ok: true, path: '/tmp/backup.db' });
		};
	}
};

String.prototype.format = function(...args) {
	return this.replace(/%s/g, () => args.shift());
};
const _ = (s) => s;
const E = (tag, attrs, ...children) => ({
	tag, attrs, children: children.flat(Infinity)
});

let mapInstance = null;
class Map {
	constructor(config) { this.config = config; this.options = {}; mapInstance = this; }
	section(cls, name) {
		const sec = {
			option: (otype, key) => {
				if (!otype)
					throw new Error('invalid form widget class for option ' + key);
				const o = { key, formvalue: () => sample[key], value() {} };
				this.options[key] = o;
				return o;
			}
		};
		return sec;
	}
	lookupOption(name) {
		const o = this.options[name];
		return o ? [o, 'main'] : null;
	}
	render() { return Promise.resolve(E('div', { map: true })); }
}
const form = { Map, NamedSection: function() {}, Flag: 1, Value: 2, ListValue: 3 };
const view = { extend: (o) => o };
const ui = { addNotification() {} };
const location = { hostname: '192.168.10.51', reload() {} };
const confirm = () => true;

const sample = {
	enabled: '1', listen_addr: '0.0.0.0', advertise_host: 'porter.local',
	grpc_port: '6677', http_port: '6678', data_dir: '/etc/nx2-zeldanotes',
	max_msg_mb: '8', upload_scheme: 'https'
};
const status = {
	running: true, pid: '123', dns: { ok: true, answers: ['192.168.10.254'], hint: '' },
	config: sample, db: { size_bytes: 4096 }
};

const fn = new Function('rpc', 'view', 'form', 'ui', 'E', '_', 'location', 'confirm', src);
const page = fn(rpc, view, form, ui, E, _, location, confirm);

function walk(node, cb) {
	if (!node || typeof node !== 'object') return;
	if (Array.isArray(node)) { node.forEach((n) => walk(n, cb)); return; }
	cb(node);
	if (node.children) walk(node.children, cb);
}

(async () => {
	await page.load();
	const tree = await page.render([status, { lines: ['line1', 'line2'] }]);
	const buttons = [];
	let phoneLink = null;
	walk(tree, (n) => {
		if (n.tag === 'button' && typeof n.attrs.click === 'function') buttons.push(n);
		if (n.tag === 'a' && n.attrs.href && n.attrs.href.indexOf(':6678/') > -1) phoneLink = n.attrs.href;
	});
	if (phoneLink !== 'http://porter.local:6678/')
		throw new Error('phone page link should prefer advertise_host, got ' + phoneLink);
	const fallbackStatus = {
		running: true, pid: '123', dns: { ok: true, answers: [], hint: '' },
		config: Object.assign({}, sample, { advertise_host: '' }),
		lan_ip: '192.168.10.51', db: { size_bytes: 4096 }
	};
	const fallbackTree = await page.render([fallbackStatus, { lines: [] }]);
	let fallbackLink = null;
	walk(fallbackTree, (n) => {
		if (n.tag === 'a' && n.attrs.href && n.attrs.href.indexOf(':6678/') > -1) fallbackLink = n.attrs.href;
	});
	if (fallbackLink !== 'http://192.168.10.51:6678/')
		throw new Error('phone page link should use LAN IP when listen_addr is 0.0.0.0, got ' + fallbackLink);
	for (const b of buttons) await b.attrs.click();
	await mapInstance.save();

	const want = [
		['get', {}],
		['log', { lines: 60 }],
		['action', { op: 'restart' }],
		['action', { op: 'stop' }],
		['action', { op: 'start' }],
		['action', { op: 'export_db' }],
		['action', { op: 'reset_db' }],
		['set', { values: sample, apply: 1 }]
	];
	if (calls.length !== want.length)
		throw new Error('expected ' + want.length + ' RPC calls, got ' + calls.length + ': ' + JSON.stringify(calls));
	for (let i = 0; i < want.length; i++) {
		const [m, p] = want[i];
		if (calls[i].object !== 'nx2-zeldanotes' || calls[i].method !== m)
			throw new Error('call ' + i + ' method mismatch: ' + JSON.stringify(calls[i]));
		if (JSON.stringify(calls[i].params) !== JSON.stringify(p))
			throw new Error('call ' + i + ' params mismatch: ' + JSON.stringify(calls[i].params) + ' != ' + JSON.stringify(p));
	}
	console.log('PASS: all ' + want.length + ' LuCI RPC payloads match rpcd method signatures');
})().catch((e) => { console.error(e); process.exit(1); });
