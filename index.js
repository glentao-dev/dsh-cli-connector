/**
 * CLI 连接器 —— Host 半。
 *
 * 提供三个只读前端接口：
 *   GET  /cli-connector/api/list    扫描 ~/.dsh/bin 与系统 PATH
 *   POST /cli-connector/api/probe   { command } 执行登记表里的只读检测
 *   POST /cli-connector/api/reveal  { command } 在资源管理器中定位
 *
 * 不接收任意可执行文件或任意参数：command 必须是扫描结果里的 id，
 * 探测参数来自 lib/registry.js 的 verify 字段。
 */

import { probeCli, revealCli, scanClis } from './lib/scan.js';

export const name = 'cli-connector';
export const inject = ['webServer'];

const PREFIX = '/cli-connector/api';
const MAX_BODY_BYTES = 64 * 1024;

function writeJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (text === '') return {};
  const parsed = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('请求体必须是 JSON 对象');
  }
  return parsed;
}

function isLoopbackHostname(hostname) {
  const value = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return value === 'localhost'
    || value === '127.0.0.1'
    || value === '::1'
    || value.endsWith('.localhost');
}

/** 浏览器信任边界：只接受本机同源请求（与 MCP 连接器一致的最小围栏）。 */
function isTrustedRequest(request) {
  const host = request.headers.host;
  if (typeof host !== 'string' || host === '') return false;
  let hostUrl;
  try {
    hostUrl = new URL(`http://${host}`);
  } catch {
    return false;
  }
  if (!isLoopbackHostname(hostUrl.hostname)) return false;
  if (String(request.headers['sec-fetch-site'] ?? '').toLowerCase() === 'cross-site') return false;
  const origin = request.headers.origin;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === hostUrl.host;
  } catch {
    return false;
  }
}

export function apply(ctx) {
  const register = () => {
    const dispose = ctx.webServer.register({
      kind: 'prefix',
      path: PREFIX,
      handler: async (req, res) => {
        if (!isTrustedRequest(req)) {
          writeJson(res, 403, { ok: false, message: 'forbidden' });
          return;
        }
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
        const suffix = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : pathname;
        try {
          if (suffix === '/list' || suffix === '/list/') {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
              writeJson(res, 405, { ok: false, message: 'method not allowed' });
              return;
            }
            const data = scanClis();
            if (req.method === 'HEAD') {
              res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
              res.end();
              return;
            }
            writeJson(res, 200, data);
            return;
          }

          if (suffix === '/probe' || suffix === '/probe/') {
            if (req.method !== 'POST') {
              writeJson(res, 405, { ok: false, message: 'method not allowed' });
              return;
            }
            const body = await readBody(req);
            const command = typeof body.command === 'string' ? body.command.trim() : '';
            if (command === '') {
              writeJson(res, 400, { ok: false, message: '缺少 command' });
              return;
            }
            try {
              const result = await probeCli(command);
              writeJson(res, 200, { ok: true, result });
            } catch (error) {
              const message = String(error && error.message ? error.message : error);
              writeJson(res, message.startsWith('未知命令') ? 404 : 500, { ok: false, message });
            }
            return;          }

          if (suffix === '/reveal' || suffix === '/reveal/') {
            if (req.method !== 'POST') {
              writeJson(res, 405, { ok: false, message: 'method not allowed' });
              return;
            }
            const body = await readBody(req);
            const command = typeof body.command === 'string' ? body.command.trim() : '';
            writeJson(res, 200, revealCli(command === '' ? null : command));
            return;
          }

          writeJson(res, 404, { ok: false, message: 'not found' });
        } catch (error) {
          writeJson(res, 500, {
            ok: false,
            message: String(error && error.message ? error.message : error),
          });
        }
      },
    });
    return typeof dispose === 'function' ? dispose : () => {};
  };

  ctx.effect(() => register(), 'cli-connector: api routes');
}
