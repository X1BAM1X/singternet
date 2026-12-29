'use strict';
// SPDX-License-Identifier: GPL-3.0-or-later
'require view';
'require fs';
'require ui';
'require uqr';

var BACKEND = '/usr/libexec/singbox-raw';

var DEFAULTS = {
	type: 'hysteria2',
	name: '',
	server: '',
	port: '443',
	password: '',
	method: 'aes-128-gcm',
	uuid: '',
	flow: '',
	vmess_security: 'auto',
	vmess_alter_id: '0',
	transport_type: '',
	transport_path: '',
	transport_host: '',
	transport_service_name: '',
	tls: true,
	server_ports: '',
	hop_interval: '',
	hop_interval_max: '',
	obfs_type: '',
	obfs_password: '',
	obfs_min_packet_size: '',
	obfs_max_packet_size: '',
	network: '',
	up_mbps: '',
	down_mbps: '',
	bbr_profile: '',
	brutal_debug: false,
	disable_chrome_parrot: false,
	sni: '',
	insecure: false,
	tls_disable_sni: false,
	tls_alpn: '',
	tls_min_version: '',
	tls_max_version: '',
	tls_cipher_suites: '',
	tls_curve_preferences: '',
	tls_utls_fingerprint: '',
	tls_reality_enabled: false,
	tls_reality_public_key: '',
	tls_reality_short_id: '',
	tls_certificate_public_key_sha256: '',
	tls_client_certificate_path: '',
	tls_client_key_path: '',
	tls_handshake_timeout: '',
	tls_ech_enabled: false,
	tls_ech_config_path: '',
	tls_ech_query_server_name: '',
	initial_packet_size: '',
	disable_path_mtu_discovery: false,
	idle_timeout: '',
	keep_alive_period: '',
	stream_receive_window: '',
	connection_receive_window: '',
	max_concurrent_streams: '',
	detour: '',
	bind_interface: '',
	inet4_bind_address: '',
	inet6_bind_address: '',
	bind_address_no_port: false,
	routing_mark: '',
	reuse_addr: false,
	netns: '',
	connect_timeout: '',
	tcp_fast_open: false,
	tcp_multi_path: false,
	disable_tcp_keep_alive: false,
	tcp_keep_alive: '',
	tcp_keep_alive_interval: '',
	udp_fragment: false,
	domain_resolver: '',
	realm_enabled: false,
	realm_server_url: '',
	realm_token: '',
	realm_realm_id: '',
	realm_stun_servers: '',
	realm_ip_version: '',
	realm_port_mapping_enabled: false,
	realm_port_mapping_timeout: '',
	realm_port_mapping_lifetime: '',
	realm_http_client: '',
	activate: true
};

var RAW_KEYS = {
	password: true,
	obfs_password: true,
	realm_token: true
};

function protocolLabel(s) {
	if (!s)
		return '-';
	if (s.type === 'vless')
		return s.tls_reality_enabled ? 'VLESS + Reality' : 'VLESS + TLS';
	if (s.type === 'trojan')
		return 'Trojan';
	if (s.type === 'shadowsocks')
		return 'Shadowsocks';
	if (s.type === 'vmess')
		return 'VMess';
	return 'Hysteria2';
}

function serverAddress(s) {
	if (!s)
		return '-';
	if (s.type === 'hysteria2') {
		if (s.realm_enabled)
			return 'Realm ' + (s.realm_realm_id || '-');
		if (s.server_ports)
			return (s.server || '-') + ' [' + s.server_ports + ']';
	}
	return (s.server || '-') + ':' + s.port;
}

function uiLang() {
	return document.documentElement.lang || 'en';
}

function call(args) {
	return fs.exec(BACKEND, args.concat([uiLang()])).then(function(res) {
		var out = (res && res.stdout) ? res.stdout.trim() : '';
		var err = (res && res.stderr) ? res.stderr.trim() : '';
		var data;
		try {
			data = JSON.parse(out);
		} catch (e) {
			throw new Error(out || err || ('exit ' + (res ? res.code : '?')));
		}
		if (!data.ok)
			throw new Error(data.error || _('操作失败'));
		return data;
	});
}

function badge(text, color, bg) {
	return E('span', {
		'style': 'display:inline-block;padding:2px 9px;border-radius:999px;font-size:0.82em;font-weight:600;color:' + color + ';background:' + bg + ';border:1px solid ' + color + '33;'
	}, text);
}

function notifyError(err) {
	ui.addNotification(null, E('p', {}, _('操作失败：') + (err && err.message ? err.message : err)), 'info');
}

function notifyOk(msg) {
	ui.addNotification(null, E('p', {}, msg), 'info');
}

function confirmThen(msg, fn) {
	ui.showModal(_('确认操作'), [
		E('p', {}, msg),
		E('div', { 'class': 'right', 'style': 'margin-top:1em;' }, [
			E('button', { 'class': 'btn', 'click': ui.hideModal }, _('取消')),
			' ',
			E('button', {
				'class': 'btn cbi-button-action important',
				'click': function() {
					ui.hideModal();
					fn();
				}
			}, _('确定'))
		])
	]);
}

function inputRow(label, field, desc) {
	return E('div', { 'class': 'cbi-value' }, [
		E('label', { 'class': 'cbi-value-title' }, label),
		E('div', { 'class': 'cbi-value-field' }, [
			field,
			desc ? E('div', { 'class': 'cbi-value-description' }, desc) : ''
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			call(['state']).catch(function(err) {
				return { ok: false, error: err.message || String(err) };
			}),
			call(['logs', '300']).catch(function(err) {
				return { ok: false, error: err.message || String(err) };
			})
		]).then(function(res) {
			var st = res[0];
			if (st && st.ok)
				st.logs = res[1];
			return st;
		});
	},

	render: function(state) {
		if (!state || !state.ok) {
			return E('div', {}, [
				E('h2', {}, _('Singternet 代理管理面板')),
				E('div', { 'class': 'alert-message warning' },
					_('加载状态失败：') + (state && state.error ? state.error : _('未知错误')))
			]);
		}

		var servers = state.servers || [];
		var activeServer = null;
		for (var i = 0; i < servers.length; i++)
			if (servers[i].id === state.active)
				activeServer = servers[i];

		function doAction(args, okMsg, confirmMsg) {
			function go() {
				call(args).then(function() {
					notifyOk(okMsg);
					window.location.reload();
				}).catch(notifyError);
			}
			if (confirmMsg)
				confirmThen(confirmMsg, go);
			else
				go();
		}

		/* ---- 分享链接一键导入 ---- */
		var fImportLink = E('textarea', {
			'class': 'cbi-input-textarea',
			'rows': 3,
			'placeholder': _('hy2://密码@服务器:443/?sni=example.com&insecure=1&obfs=salamander&obfs-password=xxx&mport=20000-30000#节点名\\nvless://uuid@服务器:443?encryption=none&flow=xtls-rprx-vision&security=reality&sni=www.microsoft.com&fp=chrome&pbk=xxx&sid=abcd&type=tcp#节点名'),
			'style': 'width:100%;max-width:760px;font-family:monospace;'
		});
		var fImportActivate = E('input', { 'type': 'checkbox' });
		fImportActivate.checked = true;

		var importBtn = E('button', {
			'class': 'btn cbi-button cbi-button-positive important',
			'click': function(ev) {
				var link = fImportLink.value.trim();
				if (!link) {
					notifyError(new Error(_('请先粘贴分享链接')));
					return;
				}
				var btn = ev.currentTarget;
				btn.disabled = true;
				call(['import-link', link, fImportActivate.checked ? '1' : '0']).then(function(res) {
					notifyOk((res.updated ? _('已更新节点：') : _('已导入节点：')) + res.name);
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('一键导入'));

		var importSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('一键导入分享链接')),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('分享链接')),
				E('div', { 'class': 'cbi-value-field' }, [
					fImportLink,
					E('div', { 'class': 'cbi-value-description' },
						_('支持 hy2://、hysteria2://、vless://、trojan://、ss:// 和 vmess:// 链接。解析密码、UUID、flow、Reality（sni/fp/pbk/sid）、TLS、传输方式（tcp/ws/grpc/httpupgrade）、端口跳跃、混淆等参数。'))
				])
			]),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('设为当前节点')),
				E('div', { 'class': 'cbi-value-field' }, [
					E('label', {}, [fImportActivate, ' ', _('导入后立即切换并重启 sing-box')]),
					' ',
					importBtn
				])
			])
		]);

		/* ---- 订阅链接 ---- */
		var sub = state.subscription || {};
		var fSubUrl = E('input', {
			'type': 'password',
			'class': 'cbi-input-text',
			'placeholder': 'https://example.com/subscription',
			'style': 'width:100%;max-width:760px;'
		});
		fSubUrl.value = sub.url || '';
		var subShowBtn = E('button', {
			'class': 'btn cbi-button',
			'style': 'margin-left:8px;',
			'click': function(ev) {
				var show = (fSubUrl.type === 'password');
				fSubUrl.type = show ? 'text' : 'password';
				ev.currentTarget.firstChild.data = show ? _('隐藏') : _('显示');
			}
		}, _('显示'));
		var fSubInterval = E('input', {
			'type': 'number',
			'class': 'cbi-input-text',
			'min': '0',
			'max': '43200',
			'style': 'width:160px;'
		});
		fSubInterval.value = String(sub.interval != null ? sub.interval : 0);
		var fSubUa = E('input', {
			'type': 'text',
			'class': 'cbi-input-text',
			'placeholder': 'clash-verge/v2.2.3',
			'style': 'width:100%;max-width:420px;'
		});
		fSubUa.value = sub.user_agent || '';
		var subSaveBtn = E('button', {
			'class': 'btn cbi-button',
			'click': function(ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				call(['subscription-save', fSubUrl.value.trim(), fSubInterval.value, fSubUa.value.trim()]).then(function() {
					notifyOk(_('订阅设置已保存'));
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('保存订阅设置'));
		var subUpdateBtn = E('button', {
			'class': 'btn cbi-button cbi-button-positive important',
			'click': function(ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				call(['subscription-update', fSubUrl.value.trim(), fSubInterval.value, fSubUa.value.trim()]).then(function(res) {
					notifyOk(_('订阅更新完成：新增 %s，更新 %s，移除 %s')
						.format(res.added, res.updated, res.removed));
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('立即更新订阅'));
		var subLastUpdate = (sub.last_update && sub.last_update > 0)
			? new Date(sub.last_update * 1000).toLocaleString()
			: _('从未更新');
		var subLastAttempt = (sub.last_attempt && sub.last_attempt > 0)
			? new Date(sub.last_attempt * 1000).toLocaleString()
			: '-';
		var subStatusNodes = [
			E('span', {}, _('最近更新：') + subLastUpdate + ' · ' + _('最近尝试：') + subLastAttempt)
		];
		if (sub.last_count && sub.last_count > 0) {
			var countText = _('节点数：') + sub.last_count;
			if (sub.last_skipped && sub.last_skipped > 0)
				countText += ' · ' + _('跳过：') + sub.last_skipped;
			subStatusNodes.push(E('span', { 'style': 'margin-left:0.8em;' }, countText));
		}
		if (sub.last_error)
			subStatusNodes.push(E('div', { 'class': 'alert-message warning', 'style': 'margin-top:0.5em;' },
				_('上次错误：') + sub.last_error));
		var subscriptionSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('订阅链接')),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title', 'title': sub.url || '' }, _('订阅 URL')),
				E('div', { 'class': 'cbi-value-field' }, [
					E('div', { 'style': 'display:flex;align-items:center;flex-wrap:wrap;gap:8px;' }, [fSubUrl, subShowBtn]),
					E('div', { 'class': 'cbi-value-description' },
						_('支持标准 Base64 编码、纯文本 URI 列表和 Clash / Mihomo YAML 订阅；支持 hy2://、vless://、trojan://、ss://、vmess://。刷新时只替换订阅来源节点，手动节点保留。'))
				])
			]),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('更新间隔（分钟）')),
				E('div', { 'class': 'cbi-value-field' }, [
					fSubInterval,
					E('div', { 'class': 'cbi-value-description' },
						_('0 表示关闭自动更新；大于 0 时通过 cron 每分钟检查并按间隔更新。'))
				])
			]),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, 'User-Agent'),
				E('div', { 'class': 'cbi-value-field' }, [
					fSubUa,
					E('div', { 'class': 'cbi-value-description' },
						_('留空使用 sing-box-raw/1.4；部分服务商需要 Clash UA 才会返回 Clash YAML，例如 clash-verge/v2.2.3。'))
				])
			]),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, ''),
				E('div', { 'class': 'cbi-value-field' }, [
					subSaveBtn, ' ', subUpdateBtn,
					E('div', { 'class': 'cbi-value-description' }, subStatusNodes)
				])
			])
		]);

		/* ---- 规则集编辑 ---- */
		var ruleSets = state.rule_sets || [];
		var rsEditingTag = '';
		var rsFields = {};
		function rsText(placeholder) {
			return E('input', {
				'type': 'text',
				'class': 'cbi-input-text',
				'placeholder': placeholder || '',
				'style': 'width:100%;max-width:620px;'
			});
		}
		function rsSelect(values) {
			return E('select', { 'class': 'cbi-input-select' }, values.map(function(v) {
				return E('option', { 'value': v }, v);
			}));
		}
		rsFields.tag = rsText('geosite-example');
		rsFields.type = rsSelect(['remote', 'local']);
		rsFields.format = rsSelect(['binary', 'source']);
		rsFields.url = rsText('https://example.com/rule.srs');
		rsFields.path = rsText('/etc/sing-box/rule.srs');
		rsFields.update_interval = rsText('7d');
		rsFields.http_client = rsText('direct-http');
		var rsRows = {
			tag: inputRow(_('规则集标签'), rsFields.tag, _('唯一标识，重命名时会同步更新路由和 DNS 规则中的引用')),
			type: inputRow(_('规则集类型'), rsFields.type, 'remote / local'),
			format: inputRow(_('规则集格式'), rsFields.format, 'binary / source'),
			url: inputRow(_('远程 URL'), rsFields.url, _('remote 规则集地址，支持 http(s)')),
			path: inputRow(_('本地路径'), rsFields.path, _('local 规则集文件路径')),
			update_interval: inputRow(_('更新间隔'), rsFields.update_interval, _('sing-box 规则集下载更新间隔，例如 12h、7d；留空使用核心默认')),
			http_client: inputRow(_('HTTP 客户端'), rsFields.http_client, _('下载规则集使用的 http_client 标签，例如 direct-http'))
		};
		function updateRsFields() {
			var isRemote = (rsFields.type.value === 'remote');
			rsRows.url.style.display = isRemote ? '' : 'none';
			rsRows.update_interval.style.display = isRemote ? '' : 'none';
			rsRows.http_client.style.display = isRemote ? '' : 'none';
			rsRows.path.style.display = isRemote ? 'none' : '';
		}
		rsFields.type.addEventListener('change', updateRsFields);
		var rsSection = null;
		function resetRsForm() {
			rsEditingTag = '';
			rsFields.tag.value = '';
			rsFields.type.value = 'remote';
			rsFields.format.value = 'binary';
			rsFields.url.value = '';
			rsFields.path.value = '';
			rsFields.update_interval.value = '7d';
			rsFields.http_client.value = 'direct-http';
			rsSubmitBtn.firstChild.data = _('添加规则集');
			rsCancelBtn.style.display = 'none';
			updateRsFields();
		}
		function fillRsForm(rs) {
			rsEditingTag = rs.tag || '';
			rsFields.tag.value = rs.tag || '';
			rsFields.type.value = rs.type || 'remote';
			rsFields.format.value = rs.format || 'binary';
			rsFields.url.value = rs.url || '';
			rsFields.path.value = rs.path || '';
			rsFields.update_interval.value = rs.update_interval || '';
			rsFields.http_client.value = rs.http_client || '';
			rsSubmitBtn.firstChild.data = _('更新规则集');
			rsCancelBtn.style.display = '';
			updateRsFields();
			setTimeout(function() {
				if (rsSection && rsSection.scrollIntoView)
					rsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
			}, 0);
		}
		var rsSubmitBtn = E('button', {
			'class': 'btn cbi-button cbi-button-positive important',
			'click': function(ev) {
				var btn = ev.currentTarget;
				var payload = {
					original_tag: rsEditingTag,
					tag: rsFields.tag.value.trim(),
					type: rsFields.type.value,
					format: rsFields.format.value,
					url: rsFields.url.value.trim(),
					path: rsFields.path.value.trim(),
					update_interval: rsFields.update_interval.value.trim(),
					http_client: rsFields.http_client.value.trim()
				};
				btn.disabled = true;
				call(['save-rule-set', JSON.stringify(payload)]).then(function() {
					notifyOk(_('规则集已保存'));
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('添加规则集'));
		var rsCancelBtn = E('button', {
			'class': 'btn cbi-button',
			'style': 'margin-left:8px;display:none;',
			'click': function() { resetRsForm(); }
		}, _('取消编辑'));
		var rsRowsHtml = ruleSets.map(function(rs) {
			var addr = (rs.type === 'local') ? (rs.path || '-') : (rs.url || '-');
			var ops = [
				E('button', {
					'class': 'btn cbi-button',
					'style': 'margin-right:4px;',
					'click': function() { fillRsForm(rs); }
				}, _('编辑')),
				E('button', {
					'class': 'btn cbi-button cbi-button-negative',
					'click': function() {
						if (rs.referenced) {
							notifyError(new Error(_('该规则集仍被路由或 DNS 规则引用，无法删除')));
							return;
						}
						doAction(['delete-rule-set', rs.tag], _('规则集已删除'),
							_('确认删除规则集“%s”？').replace('%s', rs.tag));
					}
				}, _('删除'))
			];
			var refs = rs.references || [];
			var refBadge = rs.referenced
				? badge(_('引用中') + (refs.length ? ' (' + refs.length + ')' : ''), '#0969da', '#ddf4ff')
				: badge(_('未引用'), '#8b949e', '#eaeef2');
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td' }, [
					document.createTextNode((rs.tag || '-') + ' '),
					refBadge,
					refs.length ? E('div', {
						'class': 'cbi-value-description',
						'style': 'max-width:320px;word-break:break-all;'
					}, refs.join(', ')) : ''
				]),
				E('td', { 'class': 'td' }, (rs.type || '-') + ' / ' + (rs.format || '-')),
				E('td', { 'class': 'td', 'style': 'word-break:break-all;max-width:420px;' }, addr),
				E('td', { 'class': 'td' }, rs.update_interval || '-'),
				E('td', { 'class': 'td' }, ops)
			]);
		});
		rsSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('规则集')),
			ruleSets.length
				? E('div', { 'style': 'overflow-x:auto;' }, [
					E('table', { 'class': 'table' }, [
						E('thead', {}, E('tr', { 'class': 'tr' }, [
							E('th', { 'class': 'th' }, _('标签')),
							E('th', { 'class': 'th' }, _('类型 / 格式')),
							E('th', { 'class': 'th' }, _('地址')),
							E('th', { 'class': 'th' }, _('更新间隔')),
							E('th', { 'class': 'th' }, _('操作'))
						])),
						E('tbody', {}, rsRowsHtml)
					])
				])
				: E('p', {}, _('暂无规则集。')),
			E('h4', {}, _('添加 / 编辑规则集')),
			rsRows.tag, rsRows.type, rsRows.format, rsRows.url, rsRows.path,
			rsRows.update_interval, rsRows.http_client,
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, ''),
				E('div', { 'class': 'cbi-value-field' }, [rsSubmitBtn, rsCancelBtn])
			])
		]);
		resetRsForm();

		/* ---- 路由 / DNS 规则 ---- */
		function makeTagSelect(values, current) {
			var opts = (values || []).slice();
			if (current && opts.indexOf(current) < 0)
				opts.push(current);
			var sel = E('select', { 'class': 'cbi-input-select' }, opts.map(function(v) {
				return E('option', { 'value': v }, v);
			}));
			if (current)
				sel.value = current;
			return sel;
		}
		var routeFinalSel = makeTagSelect(state.outbounds || [], state.route_final || '');
		var dnsFinalSel = makeTagSelect(state.dns_servers || [], state.dns_final || '');
		var saveRoutingBtn = E('button', {
			'class': 'btn cbi-button cbi-button-positive important',
			'click': function(ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				call(['save-routing-settings', JSON.stringify({
					route_final: routeFinalSel.value,
					dns_final: dnsFinalSel.value
				})]).then(function() {
					notifyOk(_('路由 / DNS 默认出站已保存'));
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('保存默认出站'));
		var finalSettingsSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('路由 / DNS 默认出站')),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('路由默认出站')),
				E('div', { 'class': 'cbi-value-field' }, [routeFinalSel])
			]),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('DNS 默认服务器')),
				E('div', { 'class': 'cbi-value-field' }, [dnsFinalSel])
			]),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, ''),
				E('div', { 'class': 'cbi-value-field' }, [saveRoutingBtn])
			])
		]);

		function makeRuleEditor(kind, title, rules, defaultTemplate) {
			var editIndex = -1;
			var ta = E('textarea', {
				'class': 'cbi-input-textarea',
				'rows': 6,
				'style': 'width:100%;max-width:760px;font-family:monospace;'
			});
			var submitRuleBtn = E('button', {
				'class': 'btn cbi-button cbi-button-positive important',
				'click': function(ev) {
					var btn = ev.currentTarget;
					var obj;
					try {
						obj = JSON.parse(ta.value);
					} catch (e) {
						notifyError(new Error(_('规则 JSON 解析失败：') + e.message));
						return;
					}
					if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
						notifyError(new Error(_('规则必须是 JSON 对象')));
						return;
					}
					btn.disabled = true;
					call(['save-config-rule', JSON.stringify({
						kind: kind,
						index: editIndex,
						rule: obj
					})]).then(function() {
						notifyOk(_('规则已保存'));
						window.location.reload();
					}).catch(function(err) {
						btn.disabled = false;
						notifyError(err);
					});
				}
			}, _('添加规则'));
			var cancelRuleBtn = E('button', {
				'class': 'btn cbi-button',
				'style': 'margin-left:8px;display:none;',
				'click': function() { resetRuleForm(); }
			}, _('取消编辑'));
			var section = null;
			function resetRuleForm() {
				editIndex = -1;
				ta.value = defaultTemplate;
				submitRuleBtn.firstChild.data = _('添加规则');
				cancelRuleBtn.style.display = 'none';
			}
			function fillRuleForm(rule, idx) {
				editIndex = idx;
				ta.value = JSON.stringify(rule, null, 2);
				submitRuleBtn.firstChild.data = _('更新规则');
				cancelRuleBtn.style.display = '';
				setTimeout(function() {
					if (section && section.scrollIntoView)
						section.scrollIntoView({ behavior: 'smooth', block: 'start' });
				}, 0);
			}
			var ruleRows = rules.map(function(rule, idx) {
				var ops = [];
				if (idx > 0) {
					ops.push(E('button', {
						'class': 'btn cbi-button',
						'style': 'margin-right:4px;',
						'click': function() {
							doAction(['move-config-rule', JSON.stringify({ kind: kind, index: idx, dir: -1 })], _('规则已上移'));
						}
					}, _('上移')));
				}
				if (idx < rules.length - 1) {
					ops.push(E('button', {
						'class': 'btn cbi-button',
						'style': 'margin-right:4px;',
						'click': function() {
							doAction(['move-config-rule', JSON.stringify({ kind: kind, index: idx, dir: 1 })], _('规则已下移'));
						}
					}, _('下移')));
				}
				ops.push(E('button', {
					'class': 'btn cbi-button',
					'style': 'margin-right:4px;',
					'click': function() { fillRuleForm(rule, idx); }
				}, _('编辑')));
				ops.push(E('button', {
					'class': 'btn cbi-button cbi-button-negative',
					'click': function() {
						confirmThen(_('确认删除规则 #%s？').replace('%s', idx + 1), function() {
							call(['delete-config-rule', JSON.stringify({ kind: kind, index: idx })]).then(function() {
								notifyOk(_('规则已删除'));
								window.location.reload();
							}).catch(notifyError);
						});
					}
				}, _('删除')));
				return E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, String(idx + 1)),
					E('td', { 'class': 'td', 'style': 'word-break:break-all;max-width:620px;font-family:monospace;font-size:0.85em;' },
						JSON.stringify(rule)),
					E('td', { 'class': 'td' }, ops)
				]);
			});
			section = E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, title),
				rules.length
					? E('div', { 'style': 'overflow-x:auto;' }, [
						E('table', { 'class': 'table' }, [
							E('thead', {}, E('tr', { 'class': 'tr' }, [
								E('th', { 'class': 'th', 'style': 'width:50px;' }, '#'),
								E('th', { 'class': 'th' }, _('规则 JSON')),
								E('th', { 'class': 'th' }, _('操作'))
							])),
							E('tbody', {}, ruleRows)
						])
					])
					: E('p', {}, _('暂无规则。')),
				E('h4', {}, _('添加 / 编辑规则')),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, _('规则对象')),
					E('div', { 'class': 'cbi-value-field' }, [
						ta,
						E('div', { 'class': 'cbi-value-description' },
							_('编辑单个规则对象，保存前会执行 sing-box check；支持 sing-box 原生规则字段。'))
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, ''),
					E('div', { 'class': 'cbi-value-field' }, [submitRuleBtn, cancelRuleBtn])
				])
			]);
			resetRuleForm();
			return section;
		}
		var routeRulesSection = makeRuleEditor(
			'route',
			_('路由规则 (route.rules)'),
			state.route_rules || [],
			'{\n  "domain_suffix": [".example.com"],\n  "outbound": "main-out"\n}'
		);
		var dnsRulesSection = makeRuleEditor(
			'dns',
			_('DNS 规则 (dns.rules)'),
			state.dns_rules || [],
			'{\n  "domain_suffix": [".example.com"],\n  "server": "domestic-dns"\n}'
		);
		var rulesTabContent = E('div', {}, [
			rsSection,
			finalSettingsSection,
			routeRulesSection,
			dnsRulesSection
		]);

		/* ---- 表单字段 ---- */
		var fields = {};
		var rows = {};

		function addField(key, label, opts) {
			opts = opts || {};
			var el;
			if (opts.type === 'select') {
				el = E('select', { 'class': 'cbi-input-select' }, opts.options.map(function(o) {
					return E('option', { 'value': o[0] }, o[1]);
				}));
			} else if (opts.type === 'checkbox') {
				el = E('input', { 'type': 'checkbox' });
			} else {
				el = E('input', {
					'type': opts.type || 'text',
					'class': 'cbi-input-text',
					'placeholder': opts.placeholder || '',
					'style': opts.style || 'width:100%;max-width:420px;'
				});
			}
			var fieldEl = el;
			if (opts.type === 'checkbox')
				fieldEl = E('label', {}, [el, ' ' + (opts.checkboxLabel || '')]);
			var wrapper = inputRow(label, fieldEl, opts.desc || '');
			fields[key] = el;
			rows[key] = wrapper;
			return el;
		}

		addField('type', _('协议类型'), {
			type: 'select',
			options: [
				['hysteria2', 'Hysteria2'],
				['vless', 'VLESS + Reality / TLS'],
				['trojan', 'Trojan'],
				['shadowsocks', 'Shadowsocks'],
				['vmess', 'VMess']
			]
		});
		addField('name', _('名称'), { placeholder: _('例如：JP-Hy2 / JP-Reality'), desc: _('用于在列表中识别') });
		addField('server', _('服务器地址'), { placeholder: _('IP 或域名') });
		addField('port', _('主端口'), { placeholder: '443', style: 'width:120px;' });
		addField('method', _('加密方式'), {
			type: 'select',
			options: [
				['aes-128-gcm', 'aes-128-gcm'],
				['aes-256-gcm', 'aes-256-gcm'],
				['aes-192-gcm', 'aes-192-gcm'],
				['aes-128-ctr', 'aes-128-ctr'],
				['aes-192-ctr', 'aes-192-ctr'],
				['aes-256-ctr', 'aes-256-ctr'],
				['chacha20-ietf-poly1305', 'chacha20-ietf-poly1305'],
				['xchacha20-ietf-poly1305', 'xchacha20-ietf-poly1305'],
				['chacha20-ietf', 'chacha20-ietf'],
				['rc4-md5', 'rc4-md5'],
				['none', 'none'],
				['2022-blake3-aes-128-gcm', '2022-blake3-aes-128-gcm'],
				['2022-blake3-aes-256-gcm', '2022-blake3-aes-256-gcm'],
				['2022-blake3-chacha20-poly1305', '2022-blake3-chacha20-poly1305']
			]
		});
		addField('uuid', 'UUID', { placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx', desc: _('VLESS / VMess 节点必填，可随分享链接导入') });
		addField('vmess_security', _('VMess 加密'), {
			type: 'select',
			options: [['auto', 'auto'], ['aes-128-gcm', 'aes-128-gcm'], ['chacha20-poly1305', 'chacha20-poly1305'], ['none', 'none'], ['zero', 'zero']]
		});
		addField('vmess_alter_id', 'Alter ID', { placeholder: '0', style: 'width:120px;', desc: 'VMess alter_id' });
		addField('tls', 'TLS', { type: 'checkbox', checkboxLabel: _('启用 TLS') });
		addField('transport_type', _('传输方式'), {
			type: 'select',
			options: [['', 'TCP'], ['ws', 'WebSocket (ws)'], ['grpc', 'gRPC'], ['httpupgrade', 'HTTPUpgrade']]
		});
		addField('transport_path', _('传输路径'), { placeholder: '/ws', desc: _('ws / httpupgrade 的 path') });
		addField('transport_host', _('传输 Host'), { placeholder: 'cdn.example.com', desc: _('ws / httpupgrade 的 Host 请求头') });
		addField('transport_service_name', _('gRPC 服务名'), { placeholder: 'service_name' });
		addField('flow', 'Flow', {
			type: 'select',
			options: [['', _('不使用')], ['xtls-rprx-vision', 'xtls-rprx-vision']],
			desc: _('VLESS + Reality 常用 xtls-rprx-vision，可留空')
		});
		addField('tls_reality_enabled', 'Reality', { type: 'checkbox', checkboxLabel: _('启用 Reality（关闭则使用普通 TLS）') });
		addField('tls_utls_fingerprint', _('uTLS 指纹'), { placeholder: 'chrome', desc: _('例如 chrome / firefox / safari；Reality 留空默认 chrome') });
		addField('tls_reality_public_key', 'Reality Public Key', { placeholder: _('pbk，43 位 base64url 字符串') });
		addField('tls_reality_short_id', 'Reality Short ID', { placeholder: _('十六进制，偶数位且不超过 16 位，可留空') });
		addField('password', _('密码'), { type: 'password' });
		addField('server_ports', _('端口跳跃范围'), {
			placeholder: '20000:30000,40000:50000',
			desc: _('设置后忽略主端口；支持 起始:结束 或 起始-结束，多个用逗号分隔；可被 hy2:// 的 mport 导入')
		});
		addField('hop_interval', _('端口跳跃间隔'), { placeholder: '30s', style: 'width:160px;', desc: _('默认 30s') });
		addField('hop_interval_max', _('最大跳跃间隔'), { placeholder: '60s', style: 'width:160px;', desc: _('在 hop_interval 和该值之间随机选择') });
		addField('activate', _('设为当前节点'), { type: 'checkbox', checkboxLabel: _('保存后立即切换到该节点（若正在运行会重启 sing-box）') });

		/* 混淆/带宽/拥塞 */
		addField('obfs_type', _('混淆类型'), {
			type: 'select',
			options: [['', _('不使用')], ['salamander', 'salamander'], ['gecko', 'gecko']]
		});
		addField('obfs_password', _('混淆密码'), {});
		addField('obfs_min_packet_size', _('Gecko 最小数据包大小'), { placeholder: '512', style: 'width:160px;' });
		addField('obfs_max_packet_size', _('Gecko 最大数据包大小'), { placeholder: '1200', style: 'width:160px;' });
		addField('network', _('网络协议'), {
			type: 'select',
			options: [['', _('默认（全部）')], ['tcp', 'tcp'], ['udp', 'udp']]
		});
		addField('up_mbps', _('上行带宽 (Mbps)'), { placeholder: _('留空使用 BBR'), style: 'width:160px;' });
		addField('down_mbps', _('下行带宽 (Mbps)'), { placeholder: _('留空使用 BBR'), style: 'width:160px;' });
		addField('bbr_profile', _('BBR 配置'), {
			type: 'select',
			options: [['', _('默认（standard）')], ['conservative', 'conservative'], ['standard', 'standard'], ['aggressive', 'aggressive']]
		});
		addField('brutal_debug', 'Brutal CC', { type: 'checkbox', checkboxLabel: _('启用 brutal_debug 日志') });
		addField('disable_chrome_parrot', _('Chrome QUIC 指纹'), { type: 'checkbox', checkboxLabel: _('禁用 disable_chrome_parrot（禁用 Chrome 指纹模仿）') });

		/* TLS */
		addField('sni', 'TLS SNI', { placeholder: _('例如 example.com'), desc: _('留空则由核心默认处理') });
		addField('insecure', _('证书校验'), { type: 'checkbox', checkboxLabel: _('跳过证书校验（insecure，不安全）') });
		addField('tls_disable_sni', _('SNI 发送'), { type: 'checkbox', checkboxLabel: _('禁用 SNI（disable_sni）') });
		addField('tls_alpn', 'ALPN', { placeholder: 'h3', desc: _('逗号分隔，例如 h3 或 h3,http/1.1') });
		addField('tls_min_version', _('最低 TLS 版本'), {
			type: 'select',
			options: [['', _('默认')], ['1.0', '1.0'], ['1.1', '1.1'], ['1.2', '1.2'], ['1.3', '1.3']]
		});
		addField('tls_max_version', _('最高 TLS 版本'), {
			type: 'select',
			options: [['', _('默认')], ['1.0', '1.0'], ['1.1', '1.1'], ['1.2', '1.2'], ['1.3', '1.3']]
		});
		addField('tls_cipher_suites', _('TLS 密码套件'), { placeholder: _('逗号分隔，留空使用默认'), desc: _('例如 TLS_AES_128_GCM_SHA256,TLS_AES_256_GCM_SHA384') });
		addField('tls_curve_preferences', _('TLS 曲线偏好'), { placeholder: 'P256,P384,X25519', desc: _('逗号分隔') });
		addField('tls_certificate_public_key_sha256', _('公钥 SHA-256 指纹'), { placeholder: _('base64，多个用逗号分隔'), desc: _('certificate_public_key_sha256；hy2:// 的 pinSHA256 会导入到这里') });
		addField('tls_client_certificate_path', _('客户端证书路径'), { placeholder: '/path/client.pem' });
		addField('tls_client_key_path', _('客户端私钥路径'), { placeholder: '/path/client.key' });
		addField('tls_handshake_timeout', _('TLS 握手超时'), { placeholder: '15s', style: 'width:160px;' });
		addField('tls_ech_enabled', 'ECH', { type: 'checkbox', checkboxLabel: _('启用 ECH') });
		addField('tls_ech_config_path', _('ECH 配置路径'), { placeholder: '/path/ech.pem' });
		addField('tls_ech_query_server_name', _('ECH 查询域名'), { placeholder: _('覆盖 ECH HTTPS 查询域名') });

		/* QUIC / HTTP2 */
		addField('initial_packet_size', _('初始 QUIC 包大小'), { placeholder: _('例如 1200'), style: 'width:160px;' });
		addField('disable_path_mtu_discovery', _('路径 MTU 发现'), { type: 'checkbox', checkboxLabel: _('禁用 disable_path_mtu_discovery') });
		addField('idle_timeout', _('空闲超时'), { placeholder: '30s', style: 'width:160px;', desc: _('disable_chrome_parrot 未禁用时可能被 Chrome 参数覆盖') });
		addField('keep_alive_period', _('保活周期'), { placeholder: '30s', style: 'width:160px;' });
		addField('stream_receive_window', _('流接收窗口'), { placeholder: '64 MB' });
		addField('connection_receive_window', _('连接接收窗口'), { placeholder: '64 MB' });
		addField('max_concurrent_streams', _('最大并发流'), { placeholder: _('例如 100'), style: 'width:160px;' });

		/* 拨号字段 */
		addField('detour', _('上游出站 (detour)'), { placeholder: _('例如 direct-out，留空默认') });
		addField('bind_interface', _('绑定接口'), { placeholder: _('例如 pppoe-wan') });
		addField('inet4_bind_address', _('IPv4 绑定地址'), { placeholder: _('例如 10.0.0.2') });
		addField('inet6_bind_address', _('IPv6 绑定地址'), { placeholder: _('例如 2001:db8::2') });
		addField('bind_address_no_port', _('不保留端口'), { type: 'checkbox', checkboxLabel: _('启用 bind_address_no_port') });
		addField('routing_mark', _('路由标记'), { placeholder: _('例如 100 或 0x64'), style: 'width:160px;' });
		addField('reuse_addr', _('复用地址'), { type: 'checkbox', checkboxLabel: _('启用 reuse_addr') });
		addField('netns', _('网络命名空间'), { placeholder: _('netns 名称或路径') });
		addField('connect_timeout', _('连接超时'), { placeholder: '5s', style: 'width:160px;' });
		addField('tcp_fast_open', 'TCP Fast Open', { type: 'checkbox', checkboxLabel: _('启用 tcp_fast_open') });
		addField('tcp_multi_path', 'TCP Multipath', { type: 'checkbox', checkboxLabel: _('启用 tcp_multi_path') });
		addField('disable_tcp_keep_alive', _('TCP 保活'), { type: 'checkbox', checkboxLabel: _('禁用 disable_tcp_keep_alive') });
		addField('tcp_keep_alive', _('TCP 保活周期'), { placeholder: '5m', style: 'width:160px;' });
		addField('tcp_keep_alive_interval', _('TCP 保活间隔'), { placeholder: '75s', style: 'width:160px;' });
		addField('udp_fragment', _('UDP 分片'), { type: 'checkbox', checkboxLabel: _('启用 udp_fragment') });
		addField('domain_resolver', _('域名解析器'), { placeholder: _('例如 domestic-dns') });

		/* Realm 会合 */
		addField('realm_enabled', _('Realm 会合'), { type: 'checkbox', checkboxLabel: _('启用 realm（会替代服务器地址 / 端口 / 端口跳跃）') });
		addField('realm_server_url', 'Realm Server URL', { placeholder: 'https://realm.example.com' });
		addField('realm_token', 'Realm Token', {});
		addField('realm_realm_id', 'Realm ID', { placeholder: _('目标服务器注册的 slot id') });
		addField('realm_stun_servers', _('STUN 服务器'), { placeholder: 'stun.example.com:3478', desc: _('多个用逗号分隔') });
		addField('realm_ip_version', _('Realm IP 版本'), {
			type: 'select',
			options: [['', _('不限制')], ['4', '4'], ['6', '6']]
		});
		addField('realm_port_mapping_enabled', _('Realm 端口映射'), { type: 'checkbox', checkboxLabel: _('启用 UPnP / NAT-PMP 端口映射') });
		addField('realm_port_mapping_timeout', _('映射超时'), { placeholder: '10s', style: 'width:160px;' });
		addField('realm_port_mapping_lifetime', _('映射租期'), { placeholder: '10m', style: 'width:160px;' });
		addField('realm_http_client', _('Realm HTTP 客户端'), { placeholder: _('http client tag（可选）') });

		var editId = '';

		function updateFields() {
			var type = fields.type.value;
			var isHy2 = (type === 'hysteria2');
			var isVless = (type === 'vless');
			var isTrojan = (type === 'trojan');
			var isSs = (type === 'shadowsocks');
			var isVmess = (type === 'vmess');
			var isTlsProto = isHy2 || isVless || isTrojan || isVmess;
			var isTransProto = isVless || isTrojan || isVmess;
			var obfs = fields.obfs_type.value;
			var realm = isHy2 && fields.realm_enabled.checked;
			var reality = fields.tls_reality_enabled.checked;
			var tr = fields.transport_type.value;

			rows.method.style.display = isSs ? '' : 'none';
			rows.password.style.display = (isHy2 || isTrojan || isSs) ? '' : 'none';
			rows.uuid.style.display = (isVless || isVmess) ? '' : 'none';
			rows.vmess_security.style.display = isVmess ? '' : 'none';
			rows.vmess_alter_id.style.display = isVmess ? '' : 'none';
			rows.tls.style.display = isVmess ? '' : 'none';
			rows.server_ports.style.display = (isHy2 && !realm) ? '' : 'none';
			rows.hop_interval.style.display = (isHy2 && !realm) ? '' : 'none';
			rows.hop_interval_max.style.display = (isHy2 && !realm) ? '' : 'none';
			rows.obfs_password.style.display = (isHy2 && obfs !== '') ? '' : 'none';
			rows.obfs_min_packet_size.style.display = (isHy2 && obfs === 'gecko') ? '' : 'none';
			rows.obfs_max_packet_size.style.display = (isHy2 && obfs === 'gecko') ? '' : 'none';

			rows.flow.style.display = isVless ? '' : 'none';
			rows.tls_reality_enabled.style.display = isVless ? '' : 'none';
			rows.tls_utls_fingerprint.style.display = (isVless || isTrojan || isVmess) ? '' : 'none';
			rows.tls_reality_public_key.style.display = (isVless && reality) ? '' : 'none';
			rows.tls_reality_short_id.style.display = (isVless && reality) ? '' : 'none';

			rows.transport_type.style.display = isTransProto ? '' : 'none';
			rows.transport_path.style.display = (isTransProto && (tr === 'ws' || tr === 'httpupgrade')) ? '' : 'none';
			rows.transport_host.style.display = (isTransProto && (tr === 'ws' || tr === 'httpupgrade')) ? '' : 'none';
			rows.transport_service_name.style.display = (isTransProto && tr === 'grpc') ? '' : 'none';

			rows.server.style.display = realm ? 'none' : '';
			rows.port.style.display = realm ? 'none' : '';
			rows.realm_server_url.style.display = realm ? '' : 'none';
			rows.realm_token.style.display = realm ? '' : 'none';
			rows.realm_realm_id.style.display = realm ? '' : 'none';
			rows.realm_stun_servers.style.display = realm ? '' : 'none';
			rows.realm_ip_version.style.display = realm ? '' : 'none';
			rows.realm_port_mapping_enabled.style.display = realm ? '' : 'none';
			rows.realm_port_mapping_timeout.style.display = (realm && fields.realm_port_mapping_enabled.checked) ? '' : 'none';
			rows.realm_port_mapping_lifetime.style.display = (realm && fields.realm_port_mapping_enabled.checked) ? '' : 'none';
			rows.realm_http_client.style.display = realm ? '' : 'none';

			if (obfsSection)
				obfsSection.style.display = isHy2 ? '' : 'none';
			if (quicSection)
				quicSection.style.display = isHy2 ? '' : 'none';
			if (realmSection)
				realmSection.style.display = isHy2 ? '' : 'none';
			if (tlsSection)
				tlsSection.style.display = isTlsProto ? '' : 'none';
			if (transportSection)
				transportSection.style.display = isTransProto ? '' : 'none';
			if (submitBtn)
				updateSubmitLabel();
		}

		fields.type.addEventListener('change', function() {
			if (fields.type.value === 'vless') {
				fields.tls_reality_enabled.checked = true;
				if (!fields.tls_utls_fingerprint.value)
					fields.tls_utls_fingerprint.value = 'chrome';
			}
			updateFields();
		});
		fields.obfs_type.addEventListener('change', updateFields);
		fields.realm_enabled.addEventListener('change', updateFields);
		fields.realm_port_mapping_enabled.addEventListener('change', updateFields);
		fields.tls_reality_enabled.addEventListener('change', updateFields);
		fields.transport_type.addEventListener('change', updateFields);

		function details(title, keys) {
			var children = [
				E('summary', { 'style': 'cursor:pointer;font-weight:600;padding:0.25em 0;' }, title)
			];
			for (var j = 0; j < keys.length; j++)
				children.push(rows[keys[j]]);
			return E('details', {
				'style': 'margin:0.8em 0;border-top:1px solid var(--hairline, rgba(0,0,0,0.08));padding-top:0.4em;'
			}, children);
		}

		var obfsSection = details(_('混淆 / 带宽 / 拥塞控制'), [
			'obfs_type', 'obfs_password', 'obfs_min_packet_size', 'obfs_max_packet_size',
			'network', 'up_mbps', 'down_mbps', 'bbr_profile', 'brutal_debug', 'disable_chrome_parrot'
		]);
		var tlsSection = details(_('TLS 参数'), [
			'sni', 'insecure', 'tls_disable_sni', 'tls_alpn', 'tls_min_version', 'tls_max_version',
			'tls_cipher_suites', 'tls_curve_preferences',
			'tls_certificate_public_key_sha256', 'tls_client_certificate_path', 'tls_client_key_path',
			'tls_handshake_timeout', 'tls_ech_enabled', 'tls_ech_config_path', 'tls_ech_query_server_name'
		]);
		var transportSection = details(_('传输方式（Transport）'), [
			'transport_type', 'transport_path', 'transport_host', 'transport_service_name'
		]);
		var quicSection = details(_('QUIC / HTTP2 参数'), [
			'initial_packet_size', 'disable_path_mtu_discovery', 'idle_timeout', 'keep_alive_period',
			'stream_receive_window', 'connection_receive_window', 'max_concurrent_streams'
		]);
		var dialSection = details(_('拨号字段（Dial）'), [
			'detour', 'bind_interface', 'inet4_bind_address', 'inet6_bind_address', 'bind_address_no_port',
			'routing_mark', 'reuse_addr', 'netns', 'connect_timeout', 'tcp_fast_open', 'tcp_multi_path',
			'disable_tcp_keep_alive', 'tcp_keep_alive', 'tcp_keep_alive_interval', 'udp_fragment', 'domain_resolver'
		]);
		var realmSection = details(_('Realm 会合（可选）'), [
			'realm_enabled', 'realm_server_url', 'realm_token', 'realm_realm_id', 'realm_stun_servers',
			'realm_ip_version', 'realm_port_mapping_enabled', 'realm_port_mapping_timeout',
			'realm_port_mapping_lifetime', 'realm_http_client'
		]);

		var submitBtn = E('button', {
			'class': 'btn cbi-button cbi-button-positive important',
			'click': function(ev) {
				var btn = ev.currentTarget;
				var payload = { id: editId, type: fields.type.value, tls: true };
				for (var k in fields) {
					var el = fields[k];
					if (el.type === 'checkbox')
						payload[k] = el.checked;
					else if (RAW_KEYS[k])
						payload[k] = el.value;
					else
						payload[k] = el.value.trim();
				}
				function clearHy2(p) {
					p.server_ports = '';
					p.hop_interval = '';
					p.hop_interval_max = '';
					p.obfs_type = '';
					p.obfs_password = '';
					p.obfs_min_packet_size = '';
					p.obfs_max_packet_size = '';
					p.network = '';
					p.up_mbps = '';
					p.down_mbps = '';
					p.bbr_profile = '';
					p.brutal_debug = false;
					p.disable_chrome_parrot = false;
					p.realm_enabled = false;
					p.realm_server_url = '';
					p.realm_token = '';
					p.realm_realm_id = '';
					p.realm_stun_servers = '';
					p.realm_ip_version = '';
					p.realm_port_mapping_enabled = false;
					p.realm_port_mapping_timeout = '';
					p.realm_port_mapping_lifetime = '';
					p.realm_http_client = '';
				}
				function clearVless(p) {
					p.flow = '';
					p.tls_reality_enabled = false;
					p.tls_reality_public_key = '';
					p.tls_reality_short_id = '';
				}
				function clearTransport(p) {
					p.transport_type = '';
					p.transport_path = '';
					p.transport_host = '';
					p.transport_service_name = '';
				}
				if (payload.type === 'vless') {
					clearHy2(payload);
					payload.password = '';
					payload.method = '';
					payload.vmess_security = 'auto';
					payload.vmess_alter_id = '0';
					payload.tls = true;
				} else if (payload.type === 'trojan') {
					clearHy2(payload);
					clearVless(payload);
					payload.uuid = '';
					payload.method = '';
					payload.vmess_security = 'auto';
					payload.vmess_alter_id = '0';
					payload.tls = true;
				} else if (payload.type === 'shadowsocks') {
					clearHy2(payload);
					clearVless(payload);
					clearTransport(payload);
					payload.uuid = '';
					payload.vmess_security = 'auto';
					payload.vmess_alter_id = '0';
					payload.tls = false;
				} else if (payload.type === 'vmess') {
					clearHy2(payload);
					clearVless(payload);
					payload.password = '';
					payload.method = '';
				} else {
					clearVless(payload);
					clearTransport(payload);
					payload.uuid = '';
					payload.method = '';
					payload.vmess_security = 'auto';
					payload.vmess_alter_id = '0';
					payload.tls = true;
				}
				btn.disabled = true;
				call(['save', JSON.stringify(payload)]).then(function() {
					notifyOk(editId ? _('节点已更新') : _('节点已添加'));
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('添加节点'));

		function updateSubmitLabel() {
			var names = {
				hysteria2: 'HY2',
				vless: 'VLESS',
				trojan: 'Trojan',
				shadowsocks: 'Shadowsocks',
				vmess: 'VMess'
			};
			var label = names[fields.type.value] || fields.type.value;
			var key = editId ? _('更新 %s 节点') : _('添加 %s 节点');
			submitBtn.firstChild.data = key.replace('%s', label);
		}

		var cancelBtn = E('button', {
			'class': 'btn cbi-button',
			'style': 'margin-left:8px;display:none;',
			'click': function() { resetForm(); }
		}, _('取消编辑'));

		function resetForm() {
			editId = '';
			for (var k in fields) {
				var el = fields[k];
				if (el.type === 'checkbox') {
					el.checked = !!DEFAULTS[k];
				} else {
					el.value = (DEFAULTS[k] != null) ? String(DEFAULTS[k]) : '';
				}
			}
			updateSubmitLabel();
			cancelBtn.style.display = 'none';
			updateFields();
		}

		var formSection = null;
		function fillForm(s) {
			editId = s.id;
			for (var k in fields) {
				var el = fields[k];
				if (el.type === 'checkbox') {
					el.checked = !!s[k];
				} else {
					el.value = (s[k] != null) ? String(s[k]) : ((DEFAULTS[k] != null) ? String(DEFAULTS[k]) : '');
				}
			}
			updateSubmitLabel();
			cancelBtn.style.display = '';
			updateFields();
			switchTab('form');
			setTimeout(function() {
				if (formSection && formSection.scrollIntoView)
					formSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
			}, 0);
		}

		/* ---- 状态栏 ---- */
		var statusBadge = state.running
			? badge(_('运行中'), '#1a7f37', '#dafbe1')
			: badge(_('已停止'), '#8b949e', '#eaeef2');
		var activeText = activeServer
			? activeServer.name + ' (' + protocolLabel(activeServer) + ' ' + serverAddress(activeServer) + ')'
			: _('未设置');
		var controlBtns = [];
		if (state.running) {
			controlBtns.push(E('button', {
				'class': 'btn cbi-button cbi-button-negative',
				'click': function() {
					doAction(['stop'], _('Sing-box 已停止，dnsmasq 已切回直连 DNS'),
						_('停止后会自动把 dnsmasq 上游切换到公共 DNS (223.5.5.5 / 119.29.29.29)，确认停止？'));
				}
			}, _('停止 Sing-box')));
			controlBtns.push(' ');
			controlBtns.push(E('button', {
				'class': 'btn cbi-button cbi-button-action',
				'click': function() {
					doAction(['restart'], _('Sing-box 已重启'));
				}
			}, _('重启 Sing-box')));
		} else {
			controlBtns.push(E('button', {
				'class': 'btn cbi-button cbi-button-positive',
				'click': function() {
					doAction(['start'], _('Sing-box 已启动，dnsmasq 已指向 127.0.0.1#5333'));
				}
			}, _('启动 Sing-box')));
		}
		controlBtns.push(' ');
		controlBtns.push(E('button', {
			'class': 'btn cbi-button',
			'click': function() {
				var enable = !state.enabled;
				doAction(['set-enabled', enable ? '1' : '0'],
					enable ? _('已开启开机自启') : _('已关闭开机自启'));
			}
		}, state.enabled ? _('关闭开机自启') : _('开启开机自启')));
		if (state.backups && state.backups.raw && state.backups.store) {
			controlBtns.push(' ');
			controlBtns.push(E('button', {
				'class': 'btn cbi-button',
				'click': function() {
					doAction(['restore-backup'], _('已恢复上一份配置'),
						_('将交换当前配置与上一份备份并重启服务，确认恢复？'));
				}
			}, _('恢复上一份配置')));
		}

		var statusSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('运行状态')),
			E('div', { 'style': 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;' }, [
				statusBadge,
				E('span', {}, 'TUN: ' + (state.tun ? _('singtun0 已创建') : _('未创建'))),
				E('span', {}, _('开机自启: ') + (state.enabled ? _('是') : _('否'))),
				E('span', {}, _('版本: ') + (state.version || '-')),
				E('span', { 'style': 'margin-left:auto;' }, controlBtns)
			]),
			E('div', {}, E('strong', {}, _('当前节点：')), activeText),
			E('p', { 'class': 'cbi-section-descr' }, [
				_('启动/停止会自动切换 dnsmasq 上游：启动 → 127.0.0.1:5333，停止 → 直连 DNS。'),
				_('仅控制 sing-box-raw 主代理实例。')
			])
		]);

		/* ---- 节点列表 ---- */
		function showShareModal(s) {
			call(['export-link', s.id]).then(function(res) {
				var ta = E('textarea', {
					'class': 'cbi-input-textarea',
					'rows': 5,
					'readonly': 'readonly',
					'style': 'width:100%;font-family:monospace;'
				});
				ta.value = res.link;
				var qrWrap = E('div', {
					'style': 'text-align:center;margin:0.8em 0;background:#fff;padding:8px;display:inline-block;'
				});
				try {
					if (uqr && uqr.renderSVG)
						qrWrap.innerHTML = uqr.renderSVG(res.link, { pixelSize: 4, ecc: 'M', border: 1 });
				} catch (e) {}
				var copyBtn = E('button', {
					'class': 'btn cbi-button cbi-button-action',
					'click': function() {
						try {
							if (navigator.clipboard && navigator.clipboard.writeText) {
								navigator.clipboard.writeText(res.link).then(function() { notifyOk(_('链接已复制')); });
							} else {
								ta.select();
								document.execCommand('copy');
								notifyOk(_('链接已复制'));
							}
						} catch (e) {
							notifyError(e);
						}
					}
				}, _('复制链接'));
				ui.showModal(_('分享节点：') + s.name, [
					E('p', {}, _('分享链接包含节点凭据，请谨慎保存和发送。')),
					E('div', { 'style': 'text-align:center;margin:0.8em 0;' }, [qrWrap]),
					ta,
					E('div', { 'class': 'right', 'style': 'margin-top:1em;' }, [
						copyBtn, ' ',
						E('button', { 'class': 'btn', 'click': ui.hideModal }, _('关闭'))
					])
				]);
			}).catch(notifyError);
		}

		var rowEntries = [];
		var rowsHtml = servers.map(function(s, sIdx) {
			var isActive = (s.id === state.active);
			var source = s.source || 'manual';
			var testEl = E('span', { 'style': 'color:#8b949e;' }, _('未测试'));
			var row = { s: s, testEl: testEl, visible: true };
			rowEntries.push(row);
			var ops = [];
			if (!isActive) {
				ops.push(E('button', {
					'class': 'btn cbi-button cbi-button-action',
					'style': 'margin-right:4px;',
					'click': function() {
						doAction(['activate', s.id], _('已切换到节点：') + s.name,
							state.running ? _('切换节点会重启 sing-box，可能短暂断流，继续？') : null);
					}
				}, _('设为当前')));
			}
			if (sIdx > 0) {
				ops.push(E('button', {
					'class': 'btn cbi-button',
					'style': 'margin-right:4px;padding:2px 8px;',
					'title': _('上移'),
					'click': function() {
						doAction(['move-node', JSON.stringify({ id: s.id, dir: -1 })], _('节点顺序已调整'));
					}
				}, '↑'));
			}
			if (sIdx < servers.length - 1) {
				ops.push(E('button', {
					'class': 'btn cbi-button',
					'style': 'margin-right:4px;padding:2px 8px;',
					'title': _('下移'),
					'click': function() {
						doAction(['move-node', JSON.stringify({ id: s.id, dir: 1 })], _('节点顺序已调整'));
					}
				}, '↓'));
			}
			ops.push(E('button', {
				'class': 'btn cbi-button',
				'style': 'margin-right:4px;',
				'click': function() { runNodeTest(row); }
			}, _('测试')));
			ops.push(E('button', {
				'class': 'btn cbi-button',
				'style': 'margin-right:4px;',
				'click': function() { showShareModal(s); }
			}, _('分享')));
			ops.push(E('button', {
				'class': 'btn cbi-button',
				'style': 'margin-right:4px;',
				'click': function() { fillForm(s); }
			}, _('编辑')));
			ops.push(E('button', {
				'class': 'btn cbi-button cbi-button-negative',
				'click': function() {
					doAction(['delete', s.id], _('节点已删除'),
						isActive ? _('这是当前使用中的节点，删除后会自动切换到其他节点并重启 sing-box，继续？') : _('确认删除节点“%s”？').replace('%s', s.name));
				}
			}, _('删除')));

			var tr = E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td' }, [
					document.createTextNode(s.name + ' '),
					isActive ? badge(_('当前'), '#0969da', '#ddf4ff') : '',
					source === 'subscription' ? badge(_('订阅'), '#8250df', '#fbefff') : ''
				]),
				E('td', { 'class': 'td' }, protocolLabel(s)),
				E('td', { 'class': 'td' }, serverAddress(s)),
				E('td', { 'class': 'td' }, testEl),
				E('td', { 'class': 'td' }, ops)
			]);
			row.el = tr;
			return tr;
		});

		function updateTestResult(row, ok, ms, err) {
			if (ok) {
				row.testEl.textContent = ms + ' ms';
				row.testEl.style.color = '#1a7f37';
				row.testEl.title = '';
			} else {
				row.testEl.textContent = _('失败');
				row.testEl.style.color = '#cf222e';
				row.testEl.title = err || '';
			}
		}

		function runNodeTest(row) {
			row.testEl.textContent = _('测试中...');
			row.testEl.style.color = '#0969da';
			row.testEl.title = '';
			return call(['test-node', row.s.id]).then(function(res) {
				updateTestResult(row, true, res.ms);
				return true;
			}).catch(function(err) {
				updateTestResult(row, false, 0, err && err.message ? err.message : String(err));
				return false;
			});
		}

		var fSearch = E('input', {
			'type': 'text',
			'class': 'cbi-input-text',
			'placeholder': _('搜索名称 / 地址 / 类型'),
			'style': 'width:220px;'
		});
		var fSource = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': '' }, _('全部来源')),
			E('option', { 'value': 'manual' }, _('手动')),
			E('option', { 'value': 'subscription' }, _('订阅'))
		]);
		var fProtocol = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': '' }, _('全部协议')),
			E('option', { 'value': 'hysteria2' }, 'Hysteria2'),
			E('option', { 'value': 'vless' }, 'VLESS'),
			E('option', { 'value': 'trojan' }, 'Trojan'),
			E('option', { 'value': 'shadowsocks' }, 'Shadowsocks'),
			E('option', { 'value': 'vmess' }, 'VMess')
		]);
		function applyServerFilter() {
			var q = fSearch.value.trim().toLowerCase();
			var src = fSource.value;
			var proto = fProtocol.value;
			for (var i = 0; i < rowEntries.length; i++) {
				var row = rowEntries[i];
				var s = row.s;
				var source = s.source || 'manual';
				var text = (s.name + ' ' + (s.server || '') + ' ' + s.type + ' ' + serverAddress(s)).toLowerCase();
				var visible = (!q || text.indexOf(q) >= 0) && (!src || source === src) && (!proto || s.type === proto);
				row.visible = visible;
				row.el.style.display = visible ? '' : 'none';
			}
		}
		fSearch.addEventListener('input', applyServerFilter);
		fSource.addEventListener('change', applyServerFilter);
		fProtocol.addEventListener('change', applyServerFilter);

		var testAllBtn = E('button', {
			'class': 'btn cbi-button',
			'click': function(ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				var list = [];
				for (var i = 0; i < rowEntries.length; i++)
					if (rowEntries[i].visible)
						list.push(rowEntries[i]);
				var idx = 0;
				function next() {
					if (idx >= list.length) {
						btn.disabled = false;
						notifyOk(_('节点测试完成'));
						return;
					}
					runNodeTest(list[idx++]).then(next);
				}
				next();
			}
		}, _('测试当前列表'));

		var hasSubscriptionNodes = false;
		for (var si = 0; si < servers.length; si++)
			if ((servers[si].source || 'manual') === 'subscription')
				hasSubscriptionNodes = true;
		var deleteSubBtn = null;
		if (hasSubscriptionNodes) {
			deleteSubBtn = E('button', {
				'class': 'btn cbi-button cbi-button-negative',
				'click': function() {
					doAction(['delete-subscription-nodes'], _('订阅节点已删除'),
						_('将删除所有订阅来源节点，手动节点保留，确认继续？'));
				}
			}, _('删除订阅节点'));
		}

		var listToolbar = E('div', {
			'style': 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;'
		}, [fSearch, fSource, fProtocol, testAllBtn, deleteSubBtn || '']);

		var listSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('代理服务器列表 (') + servers.length + ')'),
			servers.length
				? E('div', {}, [
					listToolbar,
					E('div', { 'style': 'overflow-x:auto;' }, [
						E('table', { 'class': 'table' }, [
							E('thead', {}, E('tr', { 'class': 'tr' }, [
								E('th', { 'class': 'th' }, _('名称')),
								E('th', { 'class': 'th' }, _('类型')),
								E('th', { 'class': 'th' }, _('地址')),
								E('th', { 'class': 'th' }, _('测试')),
								E('th', { 'class': 'th' }, _('操作'))
							])),
							E('tbody', {}, rowsHtml)
						])
					])
				])
				: E('p', {}, _('暂无节点，请在下方导入或添加。'))
		]);

		formSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('手动添加 / 编辑节点')),
			rows.type, rows.name, rows.server, rows.port,
			rows.method, rows.uuid, rows.flow,
			rows.vmess_security, rows.vmess_alter_id, rows.tls,
			rows.tls_reality_enabled, rows.tls_utls_fingerprint,
			rows.tls_reality_public_key, rows.tls_reality_short_id,
			rows.password, rows.server_ports,
			rows.hop_interval, rows.hop_interval_max, rows.activate,
			obfsSection, tlsSection, transportSection, quicSection, dialSection, realmSection,
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, ''),
				E('div', { 'class': 'cbi-value-field' }, [submitBtn, cancelBtn])
			])
		]);
		resetForm();

		/* ---- 日志 ---- */
		var logText = E('textarea', {
			'class': 'cbi-input-textarea',
			'rows': 24,
			'readonly': 'readonly',
			'style': 'width:100%;font-family:monospace;font-size:0.85em;white-space:pre;'
		});
		logText.value = (state.logs && state.logs.ok && state.logs.text) ? state.logs.text : '';
		var logRefreshBtn = E('button', {
			'class': 'btn cbi-button cbi-button-action',
			'click': function(ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				call(['logs', '300']).then(function(res) {
					logText.value = res.text || '';
					logText.scrollTop = logText.scrollHeight;
					notifyOk(_('日志已刷新'));
					btn.disabled = false;
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('刷新日志'));
		var logCopyBtn = E('button', {
			'class': 'btn cbi-button',
			'click': function() {
				try {
					if (navigator.clipboard && navigator.clipboard.writeText) {
						navigator.clipboard.writeText(logText.value).then(function() { notifyOk(_('日志已复制')); });
					} else {
						logText.select();
						document.execCommand('copy');
						notifyOk(_('日志已复制'));
					}
				} catch (e) {
					notifyError(e);
				}
			}
		}, _('复制日志'));
		var logServiceInfo = (state.logs && state.logs.ok)
			? ((state.logs.service || '') + ' / ' + (state.logs.config || ''))
			: '';
		var logsSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('Sing-box 日志')),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('服务 / 配置')),
				E('div', { 'class': 'cbi-value-field' }, [
					E('span', {}, logServiceInfo || '-'),
					E('div', { 'class': 'cbi-value-description' },
						_('显示最近 300 行 logread 中与 sing-box 相关的日志（自动去除 ANSI 颜色码）。'))
				])
			]),
			logText,
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, ''),
				E('div', { 'class': 'cbi-value-field', 'style': 'margin-top:0.5em;' }, [logRefreshBtn, ' ', logCopyBtn])
			])
		]);

		/* ---- 通用设置 ---- */
		var stSettings = state.settings || {};
		function settingsInput(value, placeholder) {
			var el = E('input', {
				'type': 'text',
				'class': 'cbi-input-text',
				'placeholder': placeholder || '',
				'style': 'width:100%;max-width:480px;'
			});
			el.value = value || '';
			return el;
		}
		var fSetService = settingsInput(stSettings.service || 'sing-box-raw', 'sing-box-raw');
		var fSetConfig = settingsInput(stSettings.config_path || '/etc/sing-box/raw.json', '/etc/sing-box/raw.json');
		var fSetOutbound = settingsInput(stSettings.outbound_tag || 'main-out', 'main-out');
		var fSetTun = settingsInput(stSettings.tun_interface || 'singtun0', 'singtun0');
		var fSetDnsmasq = E('input', { 'type': 'checkbox' });
		fSetDnsmasq.checked = (stSettings.manage_dnsmasq !== false);
		var settingsSaveBtn = E('button', {
			'class': 'btn cbi-button cbi-button-positive important',
			'click': function(ev) {
				var btn = ev.currentTarget;
				btn.disabled = true;
				call(['save-settings', JSON.stringify({
					service: fSetService.value.trim(),
					config_path: fSetConfig.value.trim(),
					outbound_tag: fSetOutbound.value.trim(),
					tun_interface: fSetTun.value.trim(),
					manage_dnsmasq: fSetDnsmasq.checked
				})]).then(function() {
					notifyOk(_('设置已保存'));
					window.location.reload();
				}).catch(function(err) {
					btn.disabled = false;
					notifyError(err);
				});
			}
		}, _('保存设置'));
		var settingsSection = E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, _('通用设置')),
			E('p', { 'class': 'cbi-section-descr' },
				_('用于适配不同的 sing-box 服务与配置。默认值保持与旧版 sing-box-raw 完全兼容。修改服务名或配置路径后请确认目标配置有效，并在需要时手动重启对应服务。')),
			E('div', { 'class': 'alert-message warning' }, [
				E('strong', {}, _('注意：')),
				' ',
				_('“管理 dnsmasq”开启时，启动/停止/重启会改写 dhcp.@dnsmasq[0] 的 server / noresolv / cachesize 并重启 dnsmasq；如果已有自定义 DNS 配置，请先备份 /etc/config/dhcp 或关闭此项。TUN 接口名与配置文件内的 tun inbound 必须一致，且不要与其它代理的 TUN 冲突。')
			]),
			inputRow(_('服务名'), fSetService, _('对应 /etc/init.d/<服务名>，默认 sing-box-raw')),
			inputRow(_('配置文件路径'), fSetConfig, _('/etc 下的 .json 路径，默认 /etc/sing-box/raw.json')),
			inputRow(_('出站标签'), fSetOutbound, _('当前节点写入/替换的 outbound tag，默认 main-out')),
			inputRow(_('TUN 接口名'), fSetTun, _('用于状态检测和重启等待，默认 singtun0')),
			inputRow(_('管理 dnsmasq'), E('label', {}, [fSetDnsmasq, ' ', _('启动/停止/重启时自动切换 dnsmasq 上游到 127.0.0.1#5333')])),
			E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, ''),
				E('div', { 'class': 'cbi-value-field' }, [settingsSaveBtn])
			])
		]);

		/* ---- 初始化 ---- */
		var initSection = null;
		if (!state.config_exists) {
			var curTuns = state.tun_interfaces || [];
			var curDnsmasq = state.dnsmasq || {};
			var initTun = (state.settings && state.settings.tun_interface) || 'singtun0';
			var initManage = E('input', { 'type': 'checkbox' });
			initManage.checked = !(curDnsmasq.custom || (state.settings && state.settings.manage_dnsmasq === false));
			var initBtn = E('button', {
				'class': 'btn cbi-button cbi-button-positive important',
				'click': function(ev) {
					var btn = ev.currentTarget;
					btn.disabled = true;
					call(['init-config', JSON.stringify({ manage_dnsmasq: initManage.checked })]).then(function() {
						notifyOk(_('基础配置已生成，请导入或添加节点后启动服务'));
						window.location.reload();
					}).catch(function(err) {
						btn.disabled = false;
						notifyError(err);
					});
				}
			}, _('初始化基础配置'));
			initSection = E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('初始化 Sing-box 配置')),
				E('p', {}, _('检测到当前配置文件不存在。可以生成一份最小可用的基础配置（TUN + DNS 5333 + mixed 5330 + direct-out/main-out 占位）。')),
				E('div', { 'class': 'alert-message warning' }, [
					E('strong', {}, _('初始化警告：')),
					E('ul', {}, [
						E('li', {}, _('将在配置文件中声明 TUN 入站（接口 ') + initTun + _('，auto_route + auto_redirect），并监听 DNS 127.0.0.1:5333 和 mixed 5330。')),
						E('li', {}, _('如果路由器上已有 OpenClash / PassWall / HomeProxy 等其他代理，或已存在其他 TUN 接口，请先停用，避免 TUN / 路由冲突。') + (curTuns.length ? _(' 当前检测到 TUN：') + curTuns.join(', ') : '')),
						E('li', {}, _('如果开启“管理 dnsmasq”，启动/停止服务会改写 dhcp.@dnsmasq[0] 的 server / noresolv / cachesize 并重启 dnsmasq。当前 dnsmasq：servers=') + (curDnsmasq.servers || _('(空)')) + ', noresolv=' + (curDnsmasq.noresolv || _('(空)')) + ', cachesize=' + (curDnsmasq.cachesize || _('(空)')) + _('。已有自定义 DNS 的用户建议关闭此项。'))
					])
				]),
				E('div', { 'class': 'cbi-value' }, [
					E('label', { 'class': 'cbi-value-title' }, _('初始化后启用管理 dnsmasq')),
					E('div', { 'class': 'cbi-value-field' }, [
						E('label', {}, [initManage, ' ', _('启动/停止时自动切换 dnsmasq 上游')]),
						' ',
						initBtn
					])
				])
			]);
		} else if (!state.config_valid) {
			initSection = E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('配置校验警告')),
				E('div', { 'class': 'alert-message warning' },
					_('当前配置文件存在但 sing-box check 未通过，请先修复配置文件；初始化只会在配置文件不存在时生成，不会覆盖已有配置。'))
			]);
		}

		/* ---- 选项卡 ---- */
		var tabButtons = {};
		var tabPanels = {};
		var tabDefs = [
			{ id: 'import', title: _('导入链接'), content: importSection },
			{ id: 'subscription', title: _('订阅链接'), content: subscriptionSection },
			{ id: 'servers', title: _('代理服务器列表'), content: listSection },
			{ id: 'rulesets', title: _('规则集'), content: rulesTabContent },
			{ id: 'form', title: _('手动添加 / 编辑节点'), content: formSection },
			{ id: 'logs', title: _('日志'), content: logsSection },
			{ id: 'settings', title: _('设置'), content: settingsSection }
		];
		var tabList = [];
		var tabPanelList = [];
		tabDefs.forEach(function(t) {
			var id = t.id;
			var panel = E('div', {
				'class': 'cbi-tab',
				'id': 'tab-panel-' + id,
				'style': 'display:none;'
			}, [t.content]);
			tabPanels[id] = panel;
			tabPanelList.push(panel);
			var btn = E('li', { 'class': 'cbi-tab' }, [
				E('a', {
					'href': '#',
					'click': function(ev) {
						if (ev && ev.preventDefault)
							ev.preventDefault();
						switchTab(id);
					}
				}, t.title)
			]);
			tabButtons[id] = btn;
			tabList.push(btn);
		});
		function switchTab(id) {
			if (!tabPanels[id])
				return;
			for (var key in tabPanels) {
				var active = (key === id);
				tabPanels[key].style.display = active ? 'block' : 'none';
				tabButtons[key].className = active ? 'cbi-tab cbi-tab-active' : 'cbi-tab';
			}
			try {
				if (window.sessionStorage)
					window.sessionStorage.setItem('singternet-tab', id);
			} catch (e) {}
			try {
				if (window.history && window.history.replaceState)
					window.history.replaceState(null, '', '#' + id);
				else if (window.location)
					window.location.hash = id;
			} catch (e) {}
		}
		var initialTab = 'import';
		try {
			var hashTab = (window.location && window.location.hash) ? window.location.hash.replace(/^#/, '') : '';
			var savedTab = window.sessionStorage ? window.sessionStorage.getItem('singternet-tab') : null;
			if (hashTab && tabPanels[hashTab])
				initialTab = hashTab;
			else if (savedTab && tabPanels[savedTab])
				initialTab = savedTab;
		} catch (e) {}
		switchTab(initialTab);
		var tabsContainer = E('div', { 'class': 'cbi-tabcontainer' }, [
			E('ul', { 'class': 'cbi-tabmenu' }, tabList),
			E('div', { 'class': 'cbi-tabcontainer-content' }, tabPanelList)
		]);

		var rootChildren = [
			E('h2', {}, _('Singternet 代理管理面板')),
			statusSection
		];
		if (initSection)
			rootChildren.push(initSection);
		rootChildren.push(tabsContainer);
		return E('div', {}, rootChildren);
	},

	handleSaveApply: null,
	handleReset: null
});
