'use strict';
'require view';
'require form';
'require rpc';
'require ui';
'require dom';

var callGet = rpc.declare({ object: 'nx2-zeldanotes', method: 'get', params: [], expect: { '': {} } });
var callSet = rpc.declare({ object: 'nx2-zeldanotes', method: 'set', params: ['values', 'apply'], expect: { '': {} } });
var callAction = rpc.declare({ object: 'nx2-zeldanotes', method: 'action', params: ['op'], expect: { '': {} } });
var callLog = rpc.declare({ object: 'nx2-zeldanotes', method: 'log', params: ['lines'], expect: { '': {} } });

return view.extend({
	load: function() {
		return Promise.all([ callGet(), callLog(60) ]);
	},

	render: function(data) {
		var status = data[0], logs = data[1] || {};
		var m, s, f;
		var body = E('div', { 'class': 'cbi-section' });
		var listen = status.config.listen_addr || '';
		var phoneHost = status.config.advertise_host ||
			(listen && listen !== '0.0.0.0' && listen !== '::' ? listen : '') ||
			status.lan_ip || location.hostname || listen;
		var phoneUrl = 'http://' + phoneHost + ':' + status.config.http_port + '/';

		var info = E('div', { 'class': 'cbi-section' }, [
			E('h3', _('Status')),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Service') + ': '),
				E('strong', {}, status.running ? _('running (PID %s)').format(status.pid) : _('stopped'))
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('porter.local DNS') + ': '),
				E('strong', {}, status.dns.ok ? _('OK') : _('NOT RESOLVED')),
				E('span', {}, '  ' + (status.dns.answers || []).join(', '))
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Phone page') + ': '),
				E('a', { 'href': phoneUrl }, phoneUrl)
			]),
			E('div', {}, [
				E('span', { 'class': 'label' }, _('Database') + ': '),
				E('span', {}, status.db.size_bytes ? ('%d bytes').format(status.db.size_bytes) : (status.db.error || '-'))
			])
		]);

		if (!status.dns.ok) {
			body.appendChild(E('div', { 'class': 'alert-message warning' }, [
				E('p', {}, _(status.dns.hint))
			]));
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
		f = s.option(form.Value, 'listen_addr', _('Listen address'));
		f.datatype = 'ip4addr';
		f.placeholder = '0.0.0.0';
		f = s.option(form.Value, 'advertise_host', _('Advertise host'));
		f.description = _('Host returned in upload URLs (usually porter.local or spoof IP)');
		f = s.option(form.Value, 'grpc_port', _('gRPC h2c port'));
		f.datatype = 'port';
		f = s.option(form.Value, 'http_port', _('HTTP / phone page port'));
		f.datatype = 'port';
		f = s.option(form.Value, 'data_dir', _('Data directory'));
		f.description = _('SQLite database and uploaded photos; put on USB storage to spare flash');
		f = s.option(form.Value, 'max_msg_mb', _('Max gRPC message (MB)'));
		f.datatype = 'range(1,64)';
		f = s.option(form.ListValue, 'upload_scheme', _('Upload URL scheme'));
		f.value('https', 'https');
		f.value('http', 'http');

		m.save = function() {
			var keys = [ 'enabled', 'listen_addr', 'advertise_host', 'grpc_port',
				'http_port', 'data_dir', 'max_msg_mb', 'upload_scheme' ];
			var vals = {};
			for (var i = 0; i < keys.length; i++) {
				var opt = m.lookupOption(keys[i], 'main');
				if (opt && opt.length)
					vals[keys[i]] = String(opt[0].formvalue('main'));
			}
			return callSet(vals, 1).then(function(r) {
				ui.addNotification(null, E('p', {}, r.ok ? _('Configuration saved') : r.error),
					r.ok ? 'info' : 'error');
				if (r.ok)
					location.reload();
			});
		};

		var logBox = E('div', { 'class': 'cbi-section' }, [
			E('h3', _('Recent log')),
			E('pre', { 'style': 'max-height:260px;overflow:auto;white-space:pre-wrap' },
				(logs.lines || []).join('\n'))
		]);

		return m.render().then(function(mapEl) {
			return E('div', {}, [ info, body, btns, mapEl, logBox ]);
		});
	}
});
