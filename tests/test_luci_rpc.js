#!/usr/bin/env node
/* Behavioral check for status.js RPC payloads and UI contract (no router needed). */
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
const E = (tag, attrs, ...children) => {
	const node = {
		tag, attrs: attrs || {}, children: children.flat(Infinity),
		appendChild(c) { this.children.push(c); return c; },
		removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
		get firstChild() { return this.children[0] || null; }
	};
	return node;
};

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
	nup_domain: 'porter.local', grpc_port: '6677', http_port: '6678',
	data_dir: '/etc/nx2-zeldanotes', db_cache_memory: '1', db_flush_min: '5',
	max_msg_mb: '8', upload_scheme: 'https', dns_spoof: '1'
};
const status = {
	running: true, pid: '123', dns: { ok: true, answers: ['192.168.10.254'], hint: '' },
	config: sample, db: { size_bytes: 4096 },
	db_estimate: { db_bytes: 176128, flush_min: 5, daily_bytes: 50724864, rec_min: 5, rec_max: 5, on_flash: true, in_range: true }
};
const logData = {
	lines: ['Thu Dec 24 23:18:00 2026 daemon.info nx2-zeldanotes-server[7971]: [23:18:00] ready'],
	entries: [
		{ time: '23:18:00', level: 'info', text: 'ready gRPC(h2c) on 0.0.0.0:6677' },
		{ time: '23:19:01', level: 'warn', text: 'upload host not resolved' }
	]
};

const fn = new Function('rpc', 'view', 'form', 'ui', 'E', '_', 'location', 'confirm', src);
const page = fn(rpc, view, form, ui, E, _, location, confirm);

function walk(node, cb) {
	if (!node) return;
	if (typeof node !== 'object') { cb(node); return; }
	if (Array.isArray(node)) { node.forEach((n) => walk(n, cb)); return; }
	cb(node);
	if (node.children) walk(node.children, cb);
}

(async () => {
	await page.load();
	const tree = await page.render([status, logData]);
	const buttons = [];
	let phoneLink = null, hasLogTable = false, hasPre = false, badges = [], estimateText = null;
	walk(tree, (n) => {
		if (typeof n === 'string' && n.indexOf('Estimated DB write') === 0) estimateText = n;
		if (n.tag === 'button' && typeof n.attrs.click === 'function') buttons.push(n);
		if (n.tag === 'a' && n.attrs.href && n.attrs.href.indexOf(':6678/') > -1) phoneLink = n.attrs.href;
		if (n.tag === 'table' && n.attrs && n.attrs.class === 'nz-log') hasLogTable = true;
		if (n.tag === 'pre') hasPre = true;
		if (n.tag === 'span' && n.attrs && /^nz-lvl nz-/.test(n.attrs.class || '')) badges.push(n.attrs.class);
	});
	if (phoneLink !== 'http://porter.local:6678/')
		throw new Error('phone page link should prefer advertise_host, got ' + phoneLink);
	if (!hasLogTable || hasPre)
		throw new Error('recent log should render as a structured table, not raw <pre>');
	if (badges.length !== 2 || badges[0] !== 'nz-lvl nz-warn')
		throw new Error('log entries should be newest-first with level badges: ' + badges);
	if (!estimateText || estimateText.indexOf('48.4 MB') === -1 || estimateText.indexOf('5-5 minutes') === -1)
		throw new Error('missing DB write estimate hint: ' + estimateText);

	const optionKeys = Object.keys(mapInstance.options);
	if (optionKeys.length !== 12)
		throw new Error('expected 12 form options, got ' + optionKeys.length);
	for (const k of optionKeys) {
		const o = mapInstance.options[k];
		if (!o.description || o.default === undefined)
			throw new Error('option ' + k + ' missing description or default');
	}
	const flushOpt = mapInstance.options.db_flush_min;
	for (const v of ['0', '1', '5', '1440'])
		if (flushOpt.validate(flushOpt, v) !== true)
			throw new Error('db_flush_min should accept ' + v);
	for (const v of ['-1', '1441', 'abc', ''])
		if (flushOpt.validate(flushOpt, v) === true)
			throw new Error('db_flush_min should reject ' + v);

	const outOfRangeStatus = Object.assign({}, status, {
		db_estimate: Object.assign({}, status.db_estimate, { flush_min: 1440, in_range: false })
	});
	const warnTree = await page.render([outOfRangeStatus, { lines: [] }]);
	let warnText = null;
	walk(warnTree, (n) => {
		if (typeof n === 'string' && n.indexOf('Estimated DB write') === 0) warnText = n;
	});
	if (!warnText || warnText.indexOf('outside the suggested range') === -1)
		throw new Error('expected out-of-range hint, got ' + warnText);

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
		['check_nintendo_block', {}],
		['action', { op: 'restart' }],
		['action', { op: 'stop' }],
		['action', { op: 'start' }],
		['action', { op: 'flush_db' }],
		['action', { op: 'export_db' }],
		['action', { op: 'reset_db' }],
		['log', { lines: 60 }],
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
	console.log('PASS: all ' + want.length + ' LuCI RPC payloads, 9 field descriptions/defaults and structured log table verified');
})().catch((e) => { console.error(e); process.exit(1); });
