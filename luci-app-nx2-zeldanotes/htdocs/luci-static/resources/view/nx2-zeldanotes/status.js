'use strict';
'require view';
'require form';
'require rpc';
'require ui';

var callGet = rpc.declare({ object: 'nx2-zeldanotes', method: 'get', params: [], expect: { '': {} } });
var callSet = rpc.declare({ object: 'nx2-zeldanotes', method: 'set', params: ['values', 'apply'], expect: { '': {} } });
var callAction = rpc.declare({ object: 'nx2-zeldanotes', method: 'action', params: ['op'], expect: { '': {} } });
var callLog = rpc.declare({ object: 'nx2-zeldanotes', method: 'log', params: ['lines'], expect: { '': {} } });
var callConfigureBlockDns = rpc.declare({ object: 'nx2-zeldanotes', method: 'configure_block_dns', params: [], expect: { '': {} } });
var callCheckNintendoBlock = rpc.declare({ object: 'nx2-zeldanotes', method: 'check_nintendo_block', params: [], expect: { '': {} } });

return view.extend({
	load: function() {
		return Promise.all([ callGet(), callLog(60) ]);
	},

	render: function(data) {
		var status = data[0], logs = data[1] || {};
		function fmtBytes(n) {
			if (n < 1024) return n + ' B';
			if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
			if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
			return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
		}
		var m, s, f;
		var body = E('div', { 'class': 'cbi-section' });
		var listen = status.config.listen_addr || '';
		var nupDomain = status.config.nup_domain || 'porter.local';
		var grpcPort = status.config.grpc_port || '6677';
		var endpoint = nupDomain + ':' + grpcPort;
		var phoneHost = status.config.advertise_host ||
			(listen && listen !== '0.0.0.0' && listen !== '::' ? listen : '') ||
			status.lan_ip || location.hostname || listen;
		var phoneUrl = 'http://' + phoneHost + ':' + status.config.http_port + '/';
		var nb = status.nintendo_block;
		var nbStatus = !nb ? _('Not checked') : (nb.ok ? _('BLOCKED') : _('REACHABLE (UNSAFE)'));
		var nbColor = nb && !nb.ok ? 'color:#c62828;font-weight:600' : (nb && nb.ok ? 'color:#2e7d32;font-weight:600' : '');
		var blockActive = status.dns.block_state && status.dns.block_state.enabled;
		var dnsScopeHint = blockActive
			? _('With luci-app-switch2-block active, %s is served only on the dedicated DNS channel bound to Switch 2. Other devices (including this PC) use the router default DNS; open the phone page via the router IP (e.g. <lan_ip>) instead.').format(nupDomain)
			: _('Without luci-app-switch2-block, there is no separate Switch 2 DNS channel; %s is mapped in the router default DNS and resolves for all devices using this router as DNS.').format(nupDomain);
		dnsScopeHint = dnsScopeHint.replace('<lan_ip>', status.lan_ip || location.hostname);

		var wanWarn = E('div', { 'class': 'alert-message danger', 'style': 'border-left:4px solid #c62828' }, [
			E('p', {}, _('Security warning: Do not expose this OpenWrt router to the public internet for Zelda Notes unless the firmware is patched against the critical pre-login uhttpd/ubus root vulnerability (GHSA-788h-w5m4-j5xv / CVE-2026-53921, CVSS 9.8). Fixed in OpenWrt 25.12.7+ (or uhttpd >= 2026.11.05~93b05e0b); OpenWrt 24.10 and older have no fix, and changing the admin password does not mitigate it.')),
			E('p', {}, _('Zelda Notes only needs LAN access from the Switch 2 and phone. Keep LuCI/SSH and ports %s/%s off the WAN; use a VPN for remote access instead.').format(grpcPort, status.config.http_port))
		]);
		var info = E('div', { 'class': 'cbi-section' }, [
			E('h3', _('Status')),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Service') + ': '),
				E('strong', {}, status.running ? _('running (PID %s)').format(status.pid) : _('stopped'))
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Nintendo servers') + ': '),
				E('strong', { 'style': nbColor }, nbStatus),
				' ',
				E('button', { 'class': 'btn', 'style': 'padding:1px 8px;font-size:12px', 'click': function() {
					return callCheckNintendoBlock().then(function(r) {
						ui.addNotification(null, E('p', {}, _(r.hint)), r.ok ? 'info' : 'error');
						location.reload();
					});
				} }, _('Check Nintendo servers'))
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('NUP endpoint') + ': '),
				E('strong', {}, endpoint)
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Endpoint DNS') + ': '),
				E('strong', {}, status.dns.ok ? _('OK') : _('NOT RESOLVED')),
				E('span', {}, '  ' + (status.dns.answers || []).join(', '))
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Phone page') + ': '),
				E('a', { 'href': phoneUrl }, phoneUrl)
			]),
			E('div', { 'style': 'font-size:12px;opacity:.8;margin-top:4px' }, dnsScopeHint),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Database') + ': '),
				E('span', {}, (status.db.mode === 'memory' ? _('RAM cache') : _('Disk WAL')) + ' · ' +
					(status.db.memory_bytes ? ('%d bytes in RAM').format(status.db.memory_bytes) : (status.db.size_bytes ? ('%d bytes on disk').format(status.db.size_bytes) : (status.db.error || '-'))) +
					(status.db.mode === 'memory' && status.db.dirty ? ' · ' + _('unsaved changes') : ''))
			])
		]);

		if (nb && !nb.ok) {
			var hits = (nb.reachable || []).map(function(h) {
				return h.domain + ' (' + h.ip + ')';
			}).join(', ');
			body.appendChild(E('div', { 'class': 'alert-message danger', 'style': 'border-left:4px solid #c62828' }, [
				E('p', {}, _(nb.hint)),
				hits ? E('p', {}, _('Reachable hosts') + ': ' + hits) : null
			]));
		}

		if (!status.dns.ok) {
			var hint = _(status.dns.hint).replace('<lan_ip>', status.lan_ip || location.hostname);
			var warn = E('div', { 'class': 'alert-message warning' }, [
				E('p', {}, hint)
			]);
			if (status.dns.block_state && status.dns.block_state.needs_config) {
				warn.appendChild(E('p', {}, E('button', { 'class': 'btn', 'click': function() {
					if (!confirm(_('Add %s to switch2-block spoof_domain and reload DNS? The LuCI page may briefly disconnect.').format(nupDomain))) return;
					return callConfigureBlockDns().then(function(r) {
						ui.addNotification(null, E('p', {}, _(r.error || (r.ok ? 'block_configured' : 'block_failed'))), r.ok ? 'info' : 'error');
						if (r.ok) location.reload();
					});
				} }, _('Configure switch2-block DNS'))));
			}
			body.appendChild(warn);
		}

		var btns = E('div', { 'class': 'cbi-section' }, [
			E('button', { 'class': 'btn', 'click': function() {
				return callAction('restart').then(function() { location.reload(); });
			} }, _('Restart')),
			' ',
			E('button', { 'class': 'btn', 'click': function() {
				return callAction('stop').then(function() { location.reload(); });
			} }, _('Stop')),
			' ',
			E('button', { 'class': 'btn', 'click': function() {
				return callAction('start').then(function() { location.reload(); });
			} }, _('Start')),
			' ',
			E('button', { 'class': 'btn', 'click': function() {
				return callAction('flush_db').then(function(r) {
					ui.addNotification(null, E('p', {}, r.ok ? _('Database saved') : r.error), r.ok ? 'info' : 'error');
				});
			} }, _('Save database now')),
			' ',
			E('button', { 'class': 'btn', 'click': function() {
				return callAction('export_db').then(function(r) {
					ui.addNotification(null, E('p', {}, r.ok ? _('Backup: %s').format(r.path) : r.error), r.ok ? 'info' : 'error');
				});
			} }, _('Export database')),
			' ',
			E('button', { 'class': 'btn danger', 'click': function() {
				if (!confirm(_('Move the current database to a backup and start fresh?'))) return;
				return callAction('reset_db').then(function(r) {
					ui.addNotification(null, E('p', {}, r.ok ? _('Database reset') : r.error), r.ok ? 'info' : 'error');
				});
			} }, _('Reset database'))
		]);

		m = new form.Map('nx2-zeldanotes', _('Zelda Notes'), _('Local offline server for OoT Switch 2 Zelda Notes'));
		s = m.section(form.NamedSection, 'main', 'service', _('Service configuration'));

		f = s.option(form.Flag, 'enabled', _('Enable'));
		f.default = '0';
		f.description = _('Turn the local Zelda Notes server on or off. Disabled by default on install; enabling is refused unless Nintendo servers are blocked first.');

		f = s.option(form.Value, 'listen_addr', _('Listen address'));
		f.datatype = 'ip4addr';
		f.default = '0.0.0.0';
		f.placeholder = '0.0.0.0';
		f.description = _('IPv4 address to bind. 0.0.0.0 listens on every interface (recommended; covers both LAN IP and spoof IP).');

		f = s.option(form.Value, 'advertise_host', _('Advertise host'));
		f.default = '';
		f.placeholder = _('auto (router LAN IP)');
		f.description = _('Host placed in upload URLs and the phone page link. Leave empty (recommended) to auto-use the router LAN IP; set to porter.local when using switch2-block spoof_domain. Note: with switch2-block active, porter.local only resolves on Switch 2, so a PC cannot open that phone page link.');

		f = s.option(form.Value, 'nup_domain', _('NUP endpoint domain'));
		f.default = 'porter.local';
		f.placeholder = 'porter.local';
		f.description = _('Domain written into the patched game NUP (default: porter.local). Must match the NUP patcher tool; domain:port must not exceed 35 bytes. Leave empty to restore porter.local.');

		f = s.option(form.Value, 'grpc_port', _('NUP endpoint port (gRPC h2c)'));
		f.datatype = 'port';
		f.default = '6677';
		f.placeholder = '6677';
		f.description = _('Port for Switch 2 Porter gRPC (h2c) and the NUP endpoint. Recommended default: 6677; must match the NUP patcher tool and not collide with other services. Leave empty to restore 6677.');

		f = s.option(form.Value, 'http_port', _('HTTP / phone page port'));
		f.datatype = 'port';
		f.default = '6678';
		f.description = _('Port for the phone page and local API. Recommended default: 6678; must differ from the gRPC port.');

		f = s.option(form.Value, 'data_dir', _('Data directory'));
		f.default = '/etc/nx2-zeldanotes';
		f.description = _('Directory for the SQLite database and uploaded photos. Recommended: /etc/nx2-zeldanotes; use USB storage (e.g. /mnt/usb/nx2-zeldanotes) for large data.');

		f = s.option(form.Flag, 'db_cache_memory', _('SQLite memory cache'));
		f.default = '1';
		f.description = _('Keep the SQLite database in RAM and persist a snapshot periodically. Avoids WAL writes on every game event; at most db_flush_min minutes of data may be lost on sudden power loss.');

		var est = status.db_estimate;
		var flushBaseDesc = _('How often the in-memory SQLite snapshot is written to the data directory (0 = manual only, or 1-1440 minutes). Also flushed on clean shutdown or via "Save database now".');
		function ceil160(n) {
			return Math.floor((n * 16 + 9) / 10);
		}
		function formatFlushDesc(val) {
			if (!est) return flushBaseDesc;
			var v = String(val == null ? '' : val).trim();
			if (!/^\d+$/.test(v)) return flushBaseDesc;
			var flushMin = Number(v);
			var size = est.db_bytes || 0;
			var daily = (flushMin > 0 && size > 0) ? Math.floor(size * 1440 / flushMin) : 0;
			// Mirror rpcd db_write_estimate() so the live hint matches post-save output.
			var rec = size < 1024 * 1024 ? 5 : (size < 10 * 1024 * 1024 ? 10 : (size < 50 * 1024 * 1024 ? 30 : 120));
			if (est.on_flash) rec = Math.max(rec, 5);
			if (daily > 2 * 1024 * 1024 * 1024 && flushMin > 0)
				rec = Math.max(rec, ceil160(flushMin));
			rec = Math.min(rec, 1440);
			var recMin = rec;
			var recMax = Math.min(1440, Math.max(rec + 1, ceil160(rec)));
			var recDailyMin = size > 0 ? Math.floor(size * 1440 / recMax) : 0;
			var recDailyMax = size > 0 ? Math.floor(size * 1440 / recMin) : 0;
			var dailyText = flushMin === 0
				? _('manual only (no scheduled writes)')
				: _('%s per day').format(fmtBytes(daily));
			var flushHint = ' ' + _('Suggested interval %s minutes: %s-%s writes/day (%s - %s per day); database %s; current: %s').format(
				recMin + '-' + recMax,
				Math.round(1440 / recMax), Math.round(1440 / recMin),
				fmtBytes(recDailyMin), fmtBytes(recDailyMax),
				fmtBytes(size), dailyText);
			if (flushMin > 0 && !(recMin <= flushMin && flushMin <= recMax))
				flushHint += ' · ' + _('Current interval is outside the suggested range');
			if (est.on_flash && size >= 50 * 1024 * 1024)
				flushHint += ' · ' + _('Consider moving data_dir to USB storage');
			return flushBaseDesc + flushHint;
		}

		f = s.option(form.Value, 'db_flush_min', _('Persist interval (minutes)'));
		f.datatype = 'range(0,1440)';
		f.default = '5';
		f.validate = function(self, val) {
			var n = Number(val);
			if (!/^\d+$/.test(String(val).trim()) || n < 0 || n > 1440)
				return _('Must be 0 (manual only) or 1-1440 minutes');
			return true;
		};
		f.description = formatFlushDesc(est ? est.flush_min : '5');
		f.live_estimate = formatFlushDesc;

		f = s.option(form.Value, 'max_msg_mb', _('Max gRPC message (MB)'));
		f.datatype = 'range(1,64)';
		f.default = '8';
		f.description = _('Maximum gRPC message size in MB (1-64). Recommended default: 8; avoid values above 32 on low-RAM routers.');

		f = s.option(form.ListValue, 'upload_scheme', _('Upload URL scheme'));
		f.default = 'https';
		f.value('https', 'https');
		f.value('http', 'http');
		f.description = _('URL scheme returned for uploads. Recommended: https; http is unencrypted and only for local testing.');

		f = s.option(form.Flag, 'dns_spoof', _('Auto DNS mapping'));
		f.default = '1';
		f.description = _('Without luci-app-switch2-block, map the NUP endpoint domain to this router via dnsmasq (recommended: enabled). Automatically deferred when switch2-block is active.');

		m.save = function() {
			var keys = [ 'enabled', 'listen_addr', 'advertise_host', 'nup_domain', 'grpc_port',
				'http_port', 'data_dir', 'db_cache_memory', 'db_flush_min', 'max_msg_mb',
				'upload_scheme', 'dns_spoof' ];
			var vals = {};
			for (var i = 0; i < keys.length; i++) {
				var opt = m.lookupOption(keys[i], 'main');
				if (opt && opt.length)
					vals[keys[i]] = String(opt[0].formvalue('main'));
			}
			// Blank NUP domain / ports restore the built-in defaults.
			if (!vals.nup_domain || !vals.nup_domain.trim())
				vals.nup_domain = 'porter.local';
			if (!vals.grpc_port || !vals.grpc_port.trim())
				vals.grpc_port = '6677';
			if (!vals.http_port || !vals.http_port.trim())
				vals.http_port = '6678';
			return callSet(vals, 1).then(function(r) {
				if (!r.ok) {
					ui.addNotification(null, E('p', {}, r.error), 'error');
					return;
				}
				ui.addNotification(null, E('p', {}, _('Configuration saved')), 'info');
				var warnings = r.warnings || [];
				for (var j = 0; j < warnings.length; j++)
					ui.addNotification(null, E('p', {}, warnings[j]), 'warning');
				location.reload();
			});
		};

		var logBox = E('div', { 'class': 'cbi-section' });
		function renderLog(logsData) {
			while (logBox.firstChild)
				logBox.removeChild(logBox.firstChild);
			var entries = logsData.entries || (logsData.lines || []).map(function(x) {
				return { time: '', level: 'info', text: x };
			});
			logBox.appendChild(E('div', { 'class': 'cbi-section-node' }, [
				E('h3', {}, _('Recent log')),
				E('button', { 'class': 'btn', 'style': 'float:right', 'click': function() {
					return callLog(60).then(renderLog);
				} }, _('Refresh log'))
			]));
			var style = E('style', {},
				'.nz-log{width:100%;border-collapse:collapse;font-size:13px}' +
				'.nz-log th,.nz-log td{padding:5px 8px;border-bottom:1px solid rgba(128,128,128,.18);text-align:left;vertical-align:top}' +
				'.nz-log th{font-weight:600;opacity:.75}' +
				'.nz-log .nz-time{font-family:monospace;white-space:nowrap;opacity:.8}' +
				'.nz-log .nz-lvl{display:inline-block;min-width:44px;text-align:center;border-radius:3px;padding:1px 6px;font-size:11px;font-weight:600}' +
				'.nz-log .nz-info{background:rgba(0,128,255,.15)}' +
				'.nz-log .nz-warn{background:rgba(230,150,0,.22)}' +
				'.nz-log .nz-error{background:rgba(220,45,45,.22)}' +
				'.nz-log .nz-msg{white-space:pre-wrap;word-break:break-word}' +
				'.nz-log-wrap{max-height:280px;overflow:auto}' +
				'.nz-log-empty{padding:10px 0;opacity:.7}'
			);
			logBox.appendChild(style);
			if (!entries.length) {
				logBox.appendChild(E('div', { 'class': 'nz-log-empty' }, _('No recent log entries')));
				return;
			}
			var rows = entries.slice().reverse().map(function(e) {
				var lvl = e.level || 'info';
				return E('tr', {}, [
					E('td', { 'class': 'nz-time' }, e.time || ''),
					E('td', {}, E('span', { 'class': 'nz-lvl nz-' + lvl }, lvl.toUpperCase())),
					E('td', { 'class': 'nz-msg' }, e.text || '')
				]);
			});
			logBox.appendChild(E('div', { 'class': 'nz-log-wrap' }, [
				E('table', { 'class': 'nz-log' }, [
					E('thead', {}, E('tr', {}, [
						E('th', {}, _('Time')),
						E('th', {}, _('Level')),
						E('th', {}, _('Message'))
					])),
					E('tbody', {}, rows)
				])
			]));
		}
		renderLog(logs);

		return m.render().then(function(mapEl) {
			var pageEl = E('div', {}, [ E('div', { 'class': 'cbi-section' }, [ wanWarn ]), info, body, btns, mapEl, logBox ]);
			if (est && mapEl && typeof mapEl.querySelector === 'function') {
				var optEl = mapEl.querySelector('#cbi-nx2-zeldanotes-main-db_flush_min');
				if (optEl) {
					var descEl = optEl.querySelector('.cbi-value-description');
					var inputEl = optEl.querySelector('input');
					var refresh = function() {
						if (descEl && inputEl)
							descEl.textContent = formatFlushDesc(inputEl.value);
					};
					optEl.addEventListener('widget-update', refresh);
					optEl.addEventListener('widget-change', refresh);
				}
			}
			return pageEl;
		});
	}
});
