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
		get firstChild() { return this.children[0] || null; },
		querySelector(sel) { return (this.attrs && this.attrs[sel]) || null; },
		addEventListener(type, fn) { (this.listeners || (this.listeners = {}))[type] = fn; }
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
	render() {
		const descNode = { textContent: String(this.options.db_flush_min.description) };
		const inputNode = { value: sample.db_flush_min };
		const listeners = {};
		const optionRoot = {
			querySelector(sel) {
				return sel === '.cbi-value-description' ? descNode : (sel === 'input' ? inputNode : null);
			},
			addEventListener(type, fn) { listeners[type] = fn; }
		};
		const mapEl = {
			querySelector(sel) {
				return sel === '#cbi-nx2-zeldanotes-main-db_flush_min' ? optionRoot : null;
			}
		};
		this.live = { descNode, inputNode, listeners };
		return Promise.resolve(mapEl);
	}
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
	db_estimate: { db_bytes: 176128, flush_min: 5, daily_bytes: 50724864,
		rec_min: 5, rec_max: 8, rec_daily_min: 31703040, rec_daily_max: 50724864,
		on_flash: true, in_range: true }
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
	const sections = tree.children || [];
	let secWarnText = '';
	walk(sections[0], (n) => { if (typeof n === 'string') secWarnText += n; });
	if (secWarnText.indexOf('Security warning:') === -1)
		throw new Error('security warning must be the first section on the page, got: ' + secWarnText);
	const statusHeading = sections[1] && sections[1].children && sections[1].children[0];
	if (!statusHeading || statusHeading.tag !== 'h3' ||
	    (statusHeading.attrs !== 'Status' && statusHeading.children[0] !== 'Status'))
		throw new Error('Status section must immediately follow the security warning');
	const buttons = [];
	let phoneLink = null, hasLogTable = false, hasPre = false, badges = [];
	walk(tree, (n) => {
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
	const estimateText = String(mapInstance.options.db_flush_min.description);
	if (estimateText.indexOf('Suggested interval 5-8 minutes: 180-288 writes/day') === -1 ||
	    estimateText.indexOf('30.2 MB - 48.4 MB per day') === -1 ||
	    estimateText.indexOf('current: 48.4 MB per day') === -1)
		throw new Error('missing DB write estimate range hint next to flush interval: ' + estimateText);

	const live = mapInstance.live;
	const liveEstimate = mapInstance.options.db_flush_min.live_estimate;
	if (!live || !live.listeners['widget-update'] || !live.listeners['widget-change'] || typeof liveEstimate !== 'function')
		throw new Error('flush interval description must refresh on widget-update and widget-change');
	if (live.descNode.textContent !== estimateText)
		throw new Error('initial description text mismatch: ' + live.descNode.textContent);
	if (liveEstimate('1').indexOf('241.9 MB per day') === -1 ||
	    liveEstimate('1').indexOf('outside the suggested range') === -1)
		throw new Error('live estimate for 1 minute mismatch: ' + liveEstimate('1'));
	if (liveEstimate('0').indexOf('manual only (no scheduled writes)') === -1 ||
	    liveEstimate('0').indexOf('outside the suggested range') !== -1)
		throw new Error('live estimate for manual mode mismatch: ' + liveEstimate('0'));
	if (liveEstimate('abc').indexOf('Suggested interval') !== -1)
		throw new Error('invalid flush interval should not show an estimate');
	live.inputNode.value = '1';
	live.listeners['widget-update']();
	if (live.descNode.textContent.indexOf('241.9 MB per day') === -1)
		throw new Error('widget-update did not refresh description: ' + live.descNode.textContent);
	live.inputNode.value = '0';
	live.listeners['widget-change']();
	if (live.descNode.textContent.indexOf('manual only (no scheduled writes)') === -1)
		throw new Error('widget-change did not refresh description: ' + live.descNode.textContent);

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
	await page.render([outOfRangeStatus, { lines: [] }]);
	const warnText = String(mapInstance.options.db_flush_min.description);
	if (warnText.indexOf('outside the suggested range') === -1)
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
	sample.nup_domain = '';
	sample.grpc_port = '';
	sample.http_port = '';
	await mapInstance.save();
	const blank = calls[calls.length - 1];
	if (blank.method !== 'set' || blank.params.values.nup_domain !== 'porter.local' ||
	    blank.params.values.grpc_port !== '6677' || blank.params.values.http_port !== '6678')
		throw new Error('blank NUP domain/port must fall back to defaults: ' + JSON.stringify(blank.params.values));
	console.log('PASS: all ' + want.length + ' LuCI RPC payloads, 9 field descriptions/defaults, blank-to-default and structured log table verified');
})().catch((e) => { console.error(e); process.exit(1); });
