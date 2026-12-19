/**
 * 发布前冒烟：不依赖任何第三方 CLI，也不调用 DSH 宿主。
 * 用法：node scripts/smoke.mjs
 */
import assert from 'node:assert/strict';
import { BUILTIN, SYSTEM, CATEGORIES } from '../lib/registry.js';
import { scanClis, probeCli } from '../lib/scan.js';
import * as host from '../index.js';

assert.equal(host.name, 'cli-connector');
assert.deepEqual(host.inject, ['webServer']);
assert.equal(typeof host.apply, 'function');
assert.equal(Object.keys(BUILTIN).length, 0, '公开包不应内置个人命令');
assert.deepEqual(Object.keys(SYSTEM).sort(), ['dsh', 'node']);
assert.ok(CATEGORIES.length > 0);

const data = scanClis();
assert.equal(data.ok, true);
assert.equal(typeof data.binDir, 'string');
assert.equal(typeof data.configFile, 'string');
assert.ok(Array.isArray(data.items));
for (const item of data.items) {
  assert.equal(typeof item.id, 'string');
  assert.ok(Array.isArray(item.verify));
  assert.ok(['builtin', 'system', 'user', 'scanned'].includes(item.source));
}

// PATH 上的 Node 是 SDK 运行前提；验证登记表 -> 子进程 -> 回包整条链。
const node = data.items.find((item) => item.id === 'node');
assert.ok(node, '应能从 PATH 解析 node');
assert.equal(node.source, 'system');
const probe = await probeCli('node');
assert.equal(probe.ok, true, `node 检测失败：${probe.output}`);
assert.match(probe.output, /^v\d+\./);

console.log(`smoke ok: ${data.items.length} item(s), node ${probe.output.trim()}, ${probe.ms} ms`);
