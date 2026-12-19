/**
 * CLI 连接器 —— 浏览器半。
 *
 * 侧栏「CLI 连接器」入口 + 主区面板（keyed main slot），列本机 ~/.dsh/bin
 * 下的命令行入口：查看目标脚本、检测可用性、复制命令、在资源管理器定位。
 *
 * 数据来自 Host 半的三个只读接口（见 index.js），不读取任何其他插件的 DOM。
 */
window.__ModuleLoader__.load({
  id: 'dsh-cli-connector',
  factory(require) {
    const React = require('react');
    const { useCallback, useEffect, useMemo, useRef, useState } = React;
    const h = React.createElement;

    const API = '/cli-connector/api';
    const CSS_ID = 'dsh-cli-connector-css';
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Cascadia Mono", monospace';

    const css = `
.dcc-root{flex:1;min-height:0;height:100%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2329);font-family:inherit;font-size:13px;overflow:hidden}
.dcc-head{flex:none;padding:18px 22px 12px;border-bottom:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.08));display:flex;flex-direction:column;gap:9px}
.dcc-titleRow{display:flex;align-items:center;gap:9px;min-width:0}
.dcc-titleIcon{flex:none;display:inline-flex;color:var(--dsw-alias-label-secondary,#6b7280)}
.dcc-title{font-size:17px;font-weight:700;letter-spacing:.01em;white-space:nowrap}
.dcc-count{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#6b7280);font-variant-numeric:tabular-nums;white-space:nowrap}
.dcc-spacer{flex:1;min-width:8px}
.dcc-iconBtn{flex:none;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer}
.dcc-iconBtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.10))}
.dcc-sub{color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px;line-height:1.55;display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.dcc-code{font-family:${MONO};font-size:11.5px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.10));padding:1px 6px;border-radius:5px;word-break:break-all}
.dcc-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.dcc-search{flex:1 1 210px;min-width:170px;position:relative;display:flex;align-items:center}
.dcc-search input{width:100%;box-sizing:border-box;height:32px;padding:0 10px 0 30px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.12));background:var(--dsw-alias-bg-base,#fff);color:inherit;font:inherit;font-size:12.5px;outline:none}
.dcc-search input:focus{border-color:var(--dsw-alias-accent,#2e7cf6);box-shadow:0 0 0 2px rgba(46,124,246,.16)}
.dcc-searchIcon{position:absolute;left:9px;display:inline-flex;color:var(--dsw-alias-label-secondary,#8a8f99);pointer-events:none}
.dcc-btn{height:30px;padding:0 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-l3,rgba(0,0,0,.12));background:transparent;color:var(--dsw-alias-label-primary,#1f2329);font:inherit;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.dcc-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.dcc-btn:disabled{opacity:.5;cursor:default}
.dcc-btn[data-tone=primary]{background:var(--dsw-alias-accent,#2e7cf6);border-color:transparent;color:#fff;font-weight:600}
.dcc-filters{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.dcc-filter{height:24px;padding:0 9px;border-radius:999px;border:1px solid transparent;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08));color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:11.5px;cursor:pointer}
.dcc-filter[data-on=true]{background:rgba(46,124,246,.12);color:var(--dsw-alias-accent,#2e7cf6);font-weight:600}
.dcc-body{flex:1;min-height:0;overflow:auto;padding:4px 10px 26px}
.dcc-group{margin:8px 0 0}
.dcc-groupHead{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:9px 9px 5px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-secondary,#6b7280);font-size:11px;font-weight:700;letter-spacing:.06em}
.dcc-groupHead span.dcc-rule{flex:1;height:1px;background:var(--dsw-alias-border-l3,rgba(0,0,0,.08))}
.dcc-row{border:1px solid transparent;border-radius:10px;margin:1px 0}
.dcc-row[data-open=true]{border-color:var(--dsw-alias-border-l3,rgba(0,0,0,.12));background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.04))}
.dcc-rowBtn{display:flex;align-items:center;gap:9px;width:100%;padding:8px 9px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:10px}
.dcc-rowBtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.dcc-rowBtn:focus-visible{outline:2px solid var(--dsw-alias-accent,#2e7cf6);outline-offset:-2px}
.dcc-dot{flex:none;width:7px;height:7px;border-radius:50%;background:#0f9d58}
.dcc-dot[data-status=missing]{background:#d8443f}
.dcc-name{flex:none;font-family:${MONO};font-weight:700;font-size:12.5px}
.dcc-nameTitle{flex:none;color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px;max-width:190px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dcc-desc{flex:1;min-width:40px;color:var(--dsw-alias-label-secondary,#8a8f99);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dcc-chip{flex:none;font-size:10.5px;line-height:1.7;padding:0 7px;border-radius:999px;background:rgba(15,157,88,.13);color:#0b7a44;font-weight:600;white-space:nowrap}
.dcc-chip[data-tone=bad]{background:rgba(216,68,63,.13);color:#b33631}
.dcc-chip[data-tone=muted]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-secondary,#6b7280)}
.dcc-caret{flex:none;width:12px;display:inline-flex;justify-content:center;color:var(--dsw-alias-label-secondary,#8a8f99);transition:transform .15s ease}
.dcc-caret[data-open=true]{transform:rotate(90deg)}
.dcc-detail{padding:0 11px 11px 28px;display:flex;flex-direction:column;gap:7px}
.dcc-kv{display:flex;gap:8px;font-size:12px;line-height:1.55;min-width:0}
.dcc-k{flex:none;width:62px;color:var(--dsw-alias-label-secondary,#8a8f99)}
.dcc-v{min-width:0;word-break:break-all;font-family:${MONO};font-size:11.5px}
.dcc-v[data-missing=true]{color:#b33631}
.dcc-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:2px}
.dcc-out{margin:2px 0 0;padding:9px 11px;border-radius:8px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08));font-family:${MONO};font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;max-height:230px;overflow:auto;color:var(--dsw-alias-label-primary,#1f2329)}
.dcc-outMeta{font-size:11.5px;color:var(--dsw-alias-label-secondary,#6b7280);display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.dcc-outMeta b{font-weight:700}
.dcc-empty{padding:36px 20px;text-align:center;color:var(--dsw-alias-label-secondary,#8a8f99);font-size:12.5px;line-height:1.7}
.dcc-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#1f2329;color:#fff;font-size:12px;padding:7px 12px;border-radius:8px;z-index:60;box-shadow:0 6px 24px rgba(0,0,0,.22);max-width:70vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (prefers-color-scheme:dark){
  .dcc-chip{background:rgba(52,211,153,.16);color:#34d399}
  .dcc-chip[data-tone=bad]{background:rgba(248,113,113,.16);color:#f87171}
  .dcc-dot{background:#34d399}
  .dcc-dot[data-status=missing]{background:#f87171}
  .dcc-v[data-missing=true]{color:#f87171}
  .dcc-toast{background:#f3f4f6;color:#111827}
}
@media (max-width:760px){
  .dcc-head{padding:14px 14px 10px}
  .dcc-body{padding:4px 4px 20px}
  .dcc-desc{display:none}
  .dcc-nameTitle{max-width:120px}
  .dcc-detail{padding-left:16px}
}
`;

    function installCss() {
      if (typeof document === 'undefined') return () => {};
      const existing = document.getElementById(CSS_ID);
      if (existing !== null) return () => {};
      const tag = document.createElement('style');
      tag.id = CSS_ID;
      tag.textContent = css;
      document.head.appendChild(tag);
      return () => {
        if (tag.parentNode !== null) tag.parentNode.removeChild(tag);
      };
    }

    function Svg(props) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: props.size ?? 16,
        height: props.size ?? 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: props.strokeWidth ?? 1.4,
        'aria-hidden': true,
        style: { display: 'block' },
        children: props.children,
      });
    }

    function TerminalIcon(props) {
      return h(Svg, { size: props.size, strokeWidth: props.active ? 1.7 : 1.4 },
        h('rect', { x: 1.75, y: 2.75, width: 12.5, height: 10.5, rx: 2.25 }),
        h('path', { d: 'M4.6 6.05 6.85 8.1 4.6 10.15', strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M8.35 10.35h3.05', strokeLinecap: 'round' })
      );
    }

    function SearchIcon() {
      return h(Svg, { size: 13 },
        h('circle', { cx: 7, cy: 7, r: 4.4 }),
        h('path', { d: 'M10.4 10.4 13.6 13.6', strokeLinecap: 'round' })
      );
    }

    function ChevronIcon() {
      return h(Svg, { size: 10, strokeWidth: 1.8 },
        h('path', { d: 'M5.6 3.4 10.2 8l-4.6 4.6', strokeLinecap: 'round', strokeLinejoin: 'round' })
      );
    }

    function CloseIcon() {
      return h(Svg, { size: 13, strokeWidth: 1.6 },
        h('path', { d: 'M4 4l8 8M12 4l-8 8', strokeLinecap: 'round' })
      );
    }

    function RefreshIcon() {
      return h(Svg, { size: 12, strokeWidth: 1.5 },
        h('path', { d: 'M13 8a5 5 0 1 1-1.6-3.7', strokeLinecap: 'round' }),
        h('path', { d: 'M13 2.6V5h-2.4', strokeLinecap: 'round', strokeLinejoin: 'round' })
      );
    }

    function FolderIcon() {
      return h(Svg, { size: 12, strokeWidth: 1.5 },
        h('path', { d: 'M2 4.6h4l1.2 1.4H14v5.6H2z', strokeLinejoin: 'round' })
      );
    }

    function formatMs(ms) {
      if (!Number.isFinite(ms)) return '';
      if (ms < 1000) return `${Math.round(ms)} ms`;
      return `${(ms / 1000).toFixed(1)} s`;
    }

    function statusChip(item) {
      if (item.status === 'ready') {
        return h('span', { className: 'dcc-chip', title: '包装器与目标入口都存在' }, '可用');
      }
      const reason = item.wrapperExists
        ? '包装器存在，但目标脚本缺失'
        : '不在 ~/.dsh/bin';
      return h('span', { className: 'dcc-chip', 'data-tone': 'bad', title: reason }, '缺失');
    }

    function CliRow(props) {
      const { item, open, probe, probing } = props;
      const [copied, setCopied] = useState(false);
      const copyTimer = useRef(null);

      useEffect(() => () => {
        if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      }, []);

      const copy = async () => {
        const text = item.usage || item.id;
        let ok = true;
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          try {
            const area = document.createElement('textarea');
            area.value = text;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            ok = document.execCommand('copy');
            document.body.removeChild(area);
          } catch {
            ok = false;
          }
        }
        if (!ok) return;
        setCopied(true);
        if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
        copyTimer.current = window.setTimeout(() => setCopied(false), 1400);
      };

      const canProbe = typeof item.wrapper === 'string' && item.wrapper !== '';
      const result = probe;

      return h('div', { className: 'dcc-row', 'data-open': open ? 'true' : 'false' },
        h('button', {
          type: 'button',
          className: 'dcc-rowBtn',
          onClick: props.onToggle,
          'aria-expanded': open,
          title: item.description || item.id,
        },
          h('span', { className: 'dcc-dot', 'data-status': item.status }),
          h('code', { className: 'dcc-name' }, item.id),
          item.title && item.title !== item.id ? h('span', { className: 'dcc-nameTitle' }, item.title) : null,
          h('span', { className: 'dcc-desc' }, item.description || '—'),
          item.registered ? null : h('span', { className: 'dcc-chip', 'data-tone': 'muted' }, '未登记'),
          statusChip(item),
          h('span', { className: 'dcc-caret', 'data-open': open ? 'true' : 'false' }, h(ChevronIcon))
        ),
        open ? h('div', { className: 'dcc-detail' },
          h('div', { className: 'dcc-kv' },
            h('span', { className: 'dcc-k' }, '包装器'),
            h('span', { className: 'dcc-v' }, item.wrapper || '（不在 ~/.dsh/bin）')
          ),
          h('div', { className: 'dcc-kv' },
            h('span', { className: 'dcc-k' }, '目标入口'),
            h('span', { className: 'dcc-v', 'data-missing': item.entryExists === false ? 'true' : 'false' },
              item.entry || '（未识别）',
              item.entryExists === false ? '  ← 缺失' : ''
            )
          ),
          h('div', { className: 'dcc-kv' },
            h('span', { className: 'dcc-k' }, '用法'),
            h('span', { className: 'dcc-v' }, item.usage || item.id)
          ),
          h('div', { className: 'dcc-actions' },
            h('button', { type: 'button', className: 'dcc-btn', onClick: copy },
              copied ? '已复制' : '复制命令'),
            h('button', {
              type: 'button',
              className: 'dcc-btn',
              'data-tone': 'primary',
              disabled: !canProbe || probing,
              onClick: props.onProbe,
              title: canProbe ? '执行登记表里的只读检测命令' : '没有可执行的包装器',
            }, probing ? '检测中…' : '检测'),
            h('button', {
              type: 'button',
              className: 'dcc-btn',
              onClick: props.onReveal,
              title: '在资源管理器中定位包装器',
            }, h(FolderIcon), '打开位置')
          ),
          result !== undefined && result !== null
            ? (result.error !== undefined
              ? h('div', { className: 'dcc-outMeta' }, h('b', null, '检测失败'), String(result.error))
              : h('div', null,
                h('div', { className: 'dcc-outMeta' },
                  h('b', null, result.timedOut ? '检测超时' : result.ok ? '检测通过' : '检测未通过'),
                  h('span', null, [
                    `退出码 ${result.code === null ? '—' : result.code}`,
                    formatMs(result.ms),
                    result.truncated ? '输出已截断' : '',
                  ].filter(Boolean).join(' · '))
                ),
                h('pre', { className: 'dcc-out' }, result.output === '' ? '（无输出）' : result.output)
              ))
            : null
        ) : null
      );
    }

    function Panel(props) {
      const [data, setData] = useState(null);
      const [error, setError] = useState('');
      const [loading, setLoading] = useState(true);
      const [query, setQuery] = useState('');
      const [filter, setFilter] = useState('all');
      const [openIds, setOpenIds] = useState(() => new Set());
      const [probes, setProbes] = useState({});
      const [probing, setProbing] = useState({});
      const [toast, setToast] = useState('');
      const toastTimer = useRef(null);
      const alive = useRef(true);

      const showToast = useCallback((text) => {
        setToast(text);
        if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(''), 1800);
      }, []);

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          const response = await fetch(`${API}/list`, {
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!alive.current) return;
          if (!payload || payload.ok !== true) throw new Error(payload?.message || '返回格式不正确');
          setData(payload);
        } catch (cause) {
          if (!alive.current) return;
          setError(String(cause && cause.message ? cause.message : cause));
        } finally {
          if (alive.current) setLoading(false);
        }
      }, []);

      useEffect(() => {
        alive.current = true;
        load();
        return () => {
          alive.current = false;
          if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
        };
      }, [load]);

      useEffect(() => {
        if (typeof props.close !== 'function') return undefined;
        const onKeyDown = (event) => {
          if (event.key === 'Escape') props.close();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, [props.close]);

      const toggle = useCallback((id) => {
        setOpenIds((previous) => {
          const next = new Set(previous);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      }, []);

      const probe = useCallback(async (item) => {
        setProbing((previous) => ({ ...previous, [item.id]: true }));
        try {
          const response = await fetch(`${API}/probe`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ command: item.id }),
          });
          const payload = await response.json();
          if (!alive.current) return;
          setProbes((previous) => ({
            ...previous,
            [item.id]: payload && payload.ok === true
              ? payload.result
              : { error: payload?.message || `HTTP ${response.status}` },
          }));
        } catch (cause) {
          if (!alive.current) return;
          setProbes((previous) => ({
            ...previous,
            [item.id]: { error: String(cause && cause.message ? cause.message : cause) },
          }));
        } finally {
          if (alive.current) setProbing((previous) => ({ ...previous, [item.id]: false }));
        }
      }, []);

      const reveal = useCallback(async (item) => {
        try {
          const response = await fetch(`${API}/reveal`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ command: item.id }),
          });
          const payload = await response.json();
          if (!payload || payload.ok !== true) showToast(payload?.message || '打开位置失败');
        } catch (cause) {
          showToast(String(cause && cause.message ? cause.message : cause));
        }
      }, [showToast]);

      const items = Array.isArray(data?.items) ? data.items : [];
      const stats = useMemo(() => {
        let ready = 0;
        let missing = 0;
        for (const item of items) {
          if (item.status === 'ready') ready += 1;
          else missing += 1;
        }
        return { ready, missing, total: items.length };
      }, [items]);

      const filtered = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        return items.filter((item) => {
          if (filter === 'ready' && item.status !== 'ready') return false;
          if (filter === 'missing' && item.status === 'ready') return false;
          if (keyword === '') return true;
          return [item.id, item.title, item.description, item.wrapper, item.entry, item.usage]
            .filter((value) => typeof value === 'string')
            .some((value) => value.toLowerCase().includes(keyword));
        });
      }, [items, query, filter]);

      const groups = useMemo(() => {
        const categories = Array.isArray(data?.categories) ? data.categories : [];
        const result = [];
        for (const category of categories) {
          const rows = filtered.filter((item) => item.category === category.id);
          if (rows.length > 0) result.push({ id: category.id, title: category.title, rows });
        }
        const known = new Set(categories.map((category) => category.id));
        const rest = filtered.filter((item) => !known.has(item.category));
        if (rest.length > 0) result.push({ id: 'other', title: '其他', rows: rest });
        return result;
      }, [data, filtered]);

      return h('div', { className: 'dcc-root' },
        h('header', { className: 'dcc-head' },
          h('div', { className: 'dcc-titleRow' },
            h('span', { className: 'dcc-titleIcon' }, h(TerminalIcon, { size: 18 })),
            h('span', { className: 'dcc-title' }, 'CLI 连接器'),
            h('span', { className: 'dcc-count' }, loading && data === null ? '扫描中…' : `共 ${stats.total} 个`),
            h('span', { className: 'dcc-spacer' }),
            h('button', {
              type: 'button',
              className: 'dcc-iconBtn',
              onClick: load,
              title: '重新扫描 ~/.dsh/bin',
              'aria-label': '刷新',
            }, h(RefreshIcon)),
            typeof props.close === 'function'
              ? h('button', {
                type: 'button',
                className: 'dcc-iconBtn',
                onClick: props.close,
                title: '关闭面板（Esc）',
                'aria-label': '关闭',
              }, h(CloseIcon))
              : null
          ),
          h('div', { className: 'dcc-sub' },
            h('span', null, '本机命令行入口，与 MCP 连接器并列。'),
            h('span', null, '目录'),
            h('code', { className: 'dcc-code' }, data?.binDir || '%USERPROFILE%\\.dsh\\bin'),
            h('span', null, '「检测」只跑登记表里的只读命令（doctor / status / --version）。')
          ),
          h('div', { className: 'dcc-tools' },
            h('label', { className: 'dcc-search' },
              h('span', { className: 'dcc-searchIcon' }, h(SearchIcon)),
              h('input', {
                type: 'search',
                value: query,
                placeholder: '搜索名称、说明或路径',
                'aria-label': '搜索 CLI',
                onChange: (event) => setQuery(event.target.value),
              })
            ),
            h('div', { className: 'dcc-filters' },
              h('button', { type: 'button', className: 'dcc-filter', 'data-on': filter === 'all' ? 'true' : 'false', onClick: () => setFilter('all') }, `全部 ${stats.total}`),
              h('button', { type: 'button', className: 'dcc-filter', 'data-on': filter === 'ready' ? 'true' : 'false', onClick: () => setFilter('ready') }, `可用 ${stats.ready}`),
              h('button', { type: 'button', className: 'dcc-filter', 'data-on': filter === 'missing' ? 'true' : 'false', onClick: () => setFilter('missing') }, `缺失 ${stats.missing}`)
            ),
            h('button', { type: 'button', className: 'dcc-btn', onClick: () => reveal({ id: '' }) }, h(FolderIcon), '打开目录')
          )
        ),
        h('div', { className: 'dcc-body' },
          loading && data === null
            ? h('div', { className: 'dcc-empty' }, '正在扫描本机 CLI…')
            : error !== ''
              ? h('div', { className: 'dcc-empty' },
                h('div', null, `读取失败：${error}`),
                h('div', { style: { marginTop: 10 } },
                  h('button', { type: 'button', className: 'dcc-btn', onClick: load }, '重试')
                )
              )
              : filtered.length === 0
                ? h('div', { className: 'dcc-empty' }, items.length === 0 ? '没有发现可用的 CLI 包装器。' : '没有匹配的命令。')
                : groups.map((group) => h('section', { className: 'dcc-group', key: group.id },
                  h('div', { className: 'dcc-groupHead' },
                    h('span', null, group.title),
                    h('span', { className: 'dcc-rule' }),
                    h('span', null, String(group.rows.length))
                  ),
                  group.rows.map((item) => h(CliRow, {
                    key: item.id,
                    item,
                    open: openIds.has(item.id),
                    probe: probes[item.id],
                    probing: probing[item.id] === true,
                    onToggle: () => toggle(item.id),
                    onProbe: () => probe(item),
                    onReveal: () => reveal(item),
                  }))
                ))
        ),
        toast === '' ? null : h('div', { className: 'dcc-toast', role: 'status' }, toast)
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => installCss(), 'cli-connector: styles');

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'cli-connector',
          order: 45,
          label: () => 'CLI 连接器',
        }, TerminalIcon));

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'cli-connector',
          inject: () => ({
            close: () => {
              try {
                ctx.get?.('layout')?.selectPanel(null);
              } catch {
                /* layout 服务不可用时只关闭失败，不影响面板内容 */
              }
            },
          }),
        }, Panel));
      },
    };
  },
});
