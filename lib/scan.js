/**
 * 本机 CLI 扫描 / 检测 / 定位。
 *
 * 只做三件事，且全部只读：
 *  1. 扫描 ~/.dsh/bin 下的包装器，合并内置登记表与用户覆盖；
 *  2. 解析包装器里真正转发的脚本，检查存在性；
 *  3. 按登记表里的 verify 参数执行一次只读检测（不接收任意命令）。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { BUILTIN, CATEGORIES, INTERPRETERS, SYSTEM } from './registry.js';

const WRAPPER_EXT = /\.(cmd|bat|exe)$/i;
const MAX_PROBE_OUTPUT = 20000;
const PROBE_TIMEOUT_MS = 20000;

export function binDir() {
  return path.join(os.homedir(), '.dsh', 'bin');
}

function configPath() {
  return path.join(os.homedir(), '.dsh', 'cli-connector.json');
}

function expandEnv(value) {
  return String(value).replace(/%([^%]+)%/g, (whole, name) => {
    const key = Object.keys(process.env).find(
      (candidate) => candidate.toLowerCase() === String(name).toLowerCase(),
    );
    return key === undefined ? whole : process.env[key] ?? whole;
  });
}

function statFile(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile();
  } catch {
    return false;
  }
}

function normalizeEntry(value, baseDir) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const expanded = expandEnv(value.trim());
  if (path.isAbsolute(expanded)) return path.normalize(expanded);
  return path.resolve(baseDir, expanded);
}

function readUserConfig() {
  const file = configPath();
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed;
  } catch {
    return {};
  }
}

/**
 * 从包装器文本里找被转发的目标（兜底用）。
 * 例如 `"%PY%" "C:\...\bdy.py" %*` → `C:\...\bdy.py`。
 */
function parseTargetFromWrapper(wrapperFile) {
  let text;
  try {
    text = fs.readFileSync(wrapperFile, 'utf8');
  } catch {
    return null;
  }
  const quoted = [...text.matchAll(/"([A-Za-z]:\\[^"\r\n]+)"/g)].map((match) => match[1]);
  const candidates = quoted
    .map((value) => expandEnv(value))
    .filter((value) => {
      const base = path.basename(value).toLowerCase();
      if (INTERPRETERS.includes(base)) return false;
      // `cmd /c call other.cmd` 这类链式包装器：优先返回真实存在的文件。
      return true;
    });
  const existing = candidates.find((value) => statFile(value));
  if (existing !== undefined) return path.normalize(existing);
  // 没有任何候选存在时，返回第一个看起来像脚本的路径，便于界面提示“目标缺失”。
  return candidates.find((value) => /\.(py|mjs|cjs|js|ps1|cmd|bat|exe)$/i.test(value)) ?? null;
}

function scanBinWrappers() {
  const dir = binDir();
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const commands = new Map();
  for (const name of names.sort()) {
    const full = path.join(dir, name);
    if (!statFile(full)) continue;
    const ext = path.extname(name);
    if (ext !== '' && !WRAPPER_EXT.test(name)) continue;
    const command = ext === '' ? name : name.slice(0, -ext.length);
    if (command === '' || command.startsWith('.')) continue;
    commands.set(command, full);
  }
  return [...commands.entries()];
}

/** 在 PATH 里解析可执行文件（Windows 按 PATHEXT 逐个尝试）。 */
function resolveOnPath(command) {
  const pathValue = process.env.PATH ?? '';
  const exts = process.platform === 'win32'
    ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';')
    : [''];
  for (const rawDir of pathValue.split(path.delimiter)) {
    const dir = rawDir.trim().replace(/^"(.*)"$/, '$1');
    if (dir === '') continue;
    for (const ext of exts) {
      const candidate = path.join(dir, command + ext);
      if (statFile(candidate)) return path.normalize(candidate);
    }
  }
  return null;
}

function categoryOf(id) {
  return CATEGORIES.find((category) => category.id === id) ?? {
    id: 'other',
    title: '其他',
    order: 999,
  };
}

function buildItem(command, input, { wrapper, source }) {
  const category = categoryOf(input.category ?? 'dev');
  const entry = normalizeEntry(input.entry, wrapper ? path.dirname(wrapper) : binDir())
    ?? (wrapper ? parseTargetFromWrapper(wrapper) : null);
  const entryExists = entry === null ? null : statFile(entry);
  const wrapperExists = wrapper !== null && wrapper !== undefined && statFile(wrapper);
  const status = wrapperExists && entryExists !== false ? 'ready' : 'missing';
  return {
    id: command,
    title: input.title ?? command,
    description: input.description ?? '',
    category: category.id,
    categoryTitle: category.title,
    wrapper: wrapper ?? null,
    wrapperExists,
    entry,
    entryExists,
    status,
    registered: source === 'builtin' || source === 'system',
    source,
    usage: input.usage ?? (input.verify ? [command, ...input.verify].join(' ') : command),
    verify: Array.isArray(input.verify) ? input.verify.map(String) : ['--help'],
    order: Number.isFinite(input.order) ? input.order : 500,
  };
}

export function scanClis() {
  const user = readUserConfig();
  const hidden = new Set(Array.isArray(user.hidden) ? user.hidden.map(String) : []);
  const overrides = typeof user.commands === 'object' && user.commands !== null ? user.commands : {};
  const items = new Map();

  // 1) ~/.dsh/bin 下的包装器（内置登记优先）
  for (const [command, wrapper] of scanBinWrappers()) {
    if (hidden.has(command)) continue;
    const builtin = BUILTIN[command];
    const userDef = overrides[command];
    if (builtin !== undefined) {
      const merged = { ...builtin, ...(userDef ?? {}) };
      items.set(command, buildItem(command, merged, { wrapper, source: 'builtin' }));
    } else if (userDef !== undefined) {
      items.set(command, buildItem(command, userDef, { wrapper, source: 'user' }));
    } else {
      const target = parseTargetFromWrapper(wrapper);
      items.set(command, buildItem(command, {
        title: command,
        description: '未登记的包装器；可在 ~/.dsh/cli-connector.json 里补充说明。',
        category: 'dev',
        entry: target ?? '',
        usage: command,
        verify: ['--help'],
        order: 900,
      }, { wrapper, source: 'scanned' }));
    }
  }

  // 2) 登记了但包装器不在：仍然显示，状态为缺失，便于发现环境被改动
  for (const [command, builtin] of Object.entries(BUILTIN)) {
    if (hidden.has(command) || items.has(command)) continue;
    items.set(command, buildItem(command, builtin, { wrapper: null, source: 'builtin' }));
  }

  // 3) 系统 PATH 运行时
  for (const [command, definition] of Object.entries(SYSTEM)) {
    if (hidden.has(command) || items.has(command)) continue;
    const resolved = resolveOnPath(command);
    const merged = { ...definition, ...(overrides[command] ?? {}) };
    items.set(command, buildItem(command, merged, { wrapper: resolved, source: 'system' }));
  }

  // 4) 用户追加、本机也不存在的命令：照样列出（便于发现配置写错）
  for (const [command, definition] of Object.entries(overrides)) {
    if (hidden.has(command) || items.has(command)) continue;
    items.set(command, buildItem(command, definition, { wrapper: null, source: 'user' }));
  }

  const list = [...items.values()].sort((a, b) => {
    const categoryA = categoryOf(a.category).order;
    const categoryB = categoryOf(b.category).order;
    if (categoryA !== categoryB) return categoryA - categoryB;
    if (a.order !== b.order) return a.order - b.order;
    return a.id.localeCompare(b.id);
  });

  return {
    ok: true,
    binDir: binDir(),
    configFile: configPath(),
    scannedAt: new Date().toISOString(),
    platform: process.platform,
    categories: CATEGORIES,
    items: list,
  };
}

function findItem(command) {
  const data = scanClis();
  return data.items.find((item) => item.id === command) ?? null;
}

function stripAnsi(value) {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '');
}

/**
 * Python CLI 在 Windows 管道里可能按 GBK 写中文；先按 UTF-8 解，出现替换符
 * 再回退 GBK。探测时另设 PYTHONIOENCODING=utf-8，正常不会走到回退。
 */
function decodeOutput(buffer) {
  const text = buffer.toString('utf8');
  if (!text.includes('\uFFFD')) return text;
  try {
    const legacy = new TextDecoder('gbk', { fatal: false }).decode(buffer);
    return legacy.includes('\uFFFD') ? text : legacy;
  } catch {
    return text;
  }
}

/**
 * 执行一次只读检测。命令必须来自扫描结果，参数来自登记表，不接受前端任意 argv。
 */
export function probeCli(command) {
  const item = findItem(command);
  if (item === null) return Promise.reject(new Error(`未知命令：${command}`));
  const target = item.wrapper ?? item.entry;
  if (target === null || target === undefined) {
    return Promise.reject(new Error(`命令 ${command} 没有可执行的包装器或入口`));
  }
  const args = item.verify.length > 0 ? item.verify : ['--help'];
  return runCommand(target, args).then((result) => ({ ...result, item: { id: item.id, usage: item.usage } }));
}

function runCommand(target, args) {
  return new Promise((resolve) => {
    const useCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(target);
    const file = useCmd ? (process.env.ComSpec ?? 'cmd.exe') : target;
    // 新用户的 ~/.dsh/bin 可能尚不存在；此时从用户目录运行 PATH 上的系统命令。
    let cwd = binDir();
    try {
      if (!fs.statSync(cwd).isDirectory()) cwd = os.homedir();
    } catch {
      cwd = os.homedir();
    }
    const argv = useCmd
      ? ['/d', '/s', '/c', `chcp 65001>nul & "${target}"${args.length > 0 ? ' ' + args.join(' ') : ''}`]
      : args;
    const startedAt = Date.now();
    const stdout = [];
    const stderr = [];
    let timedOut = false;
    let settled = false;

    let child;
    try {
      child = spawn(file, argv, {
        cwd,
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
        // cmd.exe 不认 Node 默认的 `\"` 转义；verbatim 让引号原样到达命令行。
        windowsVerbatimArguments: useCmd,
      });
    } catch (error) {
      resolve({
        ok: false,
        code: null,
        timedOut: false,
        ms: 0,
        output: String(error && error.message ? error.message : error),
        command: [target, ...args].join(' '),
      });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill(); } catch { /* ignore */ }
      if (process.platform === 'win32' && typeof child.pid === 'number') {
        try {
          spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
        } catch { /* ignore */ }
      }
    }, PROBE_TIMEOUT_MS);

    const finish = (code, extra = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let output = stripAnsi(`${decodeOutput(Buffer.concat(stdout))}${decodeOutput(Buffer.concat(stderr))}${extra}`)
        .replace(/\r\n/g, '\n')
        .trim();
      let truncated = false;
      if (output.length > MAX_PROBE_OUTPUT) {
        output = `${output.slice(0, MAX_PROBE_OUTPUT)}\n…（输出已截断）`;
        truncated = true;
      }
      resolve({
        ok: !timedOut && code === 0,
        code,
        timedOut,
        truncated,
        ms: Date.now() - startedAt,
        command: [target, ...args].join(' '),
        args,
        output,
      });
    };

    child.stdout?.on('data', (chunk) => { stdout.push(chunk); });
    child.stderr?.on('data', (chunk) => { stderr.push(chunk); });
    child.on('error', (error) => finish(null, `\n${String(error && error.message ? error.message : error)}`));
    child.on('close', (code) => finish(code));
  });
}

/** 在资源管理器中定位包装器（或打开 bin 目录）。 */
export function revealCli(command) {
  const item = command === undefined || command === null ? null : findItem(command);
  const dir = binDir();
  const target = item?.wrapper ?? item?.entry ?? dir;
  const isWindows = process.platform === 'win32';
  const file = isWindows ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = isWindows
    ? (statFile(target) ? [`/select,${target}`] : [dir])
    : [statFile(target) ? path.dirname(target) : dir];
  try {
    const child = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    return { ok: true, target };
  } catch (error) {
    return { ok: false, message: String(error && error.message ? error.message : error), target };
  }
}
