# 实现细节

本文件面向审阅者与二次开发者。安装、配置字段与使用说明见仓库根目录的 [README](../README.md)。

## 组成

| 文件 | 职责 |
|---|---|
| `index.js` | Host 插件。注入 `webServer`，用 `ctx.effect` 注册 `/cli-connector/api` 前缀路由，导出 `name = 'cli-connector'`。 |
| `client.js` | 浏览器插件，经 `window.__ModuleLoader__.load({ id: 'dsh-cli-connector' })` 注册侧栏入口和主区面板。仅调用本插件三个接口，不读取其他插件的 DOM。 |
| `lib/registry.js` | 分类表、解释器名单、`BUILTIN`（公开版为空对象）、`SYSTEM`（`dsh`、`node`）。 |
| `lib/scan.js` | `binDir` `scanClis` `probeCli` `revealCli`。 |
| `cordis.patch.yml` | 向 DSH 插入插件行 `id: cli-connector`、`name: dsh-cli-connector`。 |
| `locale/*.json` | 插件标题与说明。未声明 `meta.detail`，详情页走 README 回退。 |

## 扫描顺序

`scanClis()` 每次调用重新读取 `~/.dsh/cli-connector.json` 并合成列表：

1. `~/.dsh/bin` 下的包装器。命中 `BUILTIN` 时合并用户覆盖（`source: builtin`）；命中用户 `commands` 用用户定义（`source: user`）；否则按未登记扫描（`source: scanned`）。
2. `BUILTIN` 中但本机没有包装器的条目，仍列出并标记缺失。公开版此表为空。
3. `SYSTEM` 中的 `dsh`、`node`：用 `PATH`（Windows 按 `PATHEXT`）解析；用户可覆盖。
4. `commands` 中本机不存在的条目，仍列出并标记缺失。

`hidden` 对以上全部来源生效。结果按分类 `order`、条目 `order`、命令名排序。

## 条目状态

- `wrapper`：包装器绝对路径；系统项为 PATH 解析结果。
- `entry`：显式登记的入口（支持 `%VAR%` 展开或相对包装器目录解析）；未登记时尝试从包装器文本中提取带盘符的引号路径并跳过解释器。
- `wrapperExists` / `entryExists`：文件是否存在；无法确定时为 `null`。
- `status`：包装器存在且入口未明确缺失时为 `ready`，否则 `missing`。它不表示命令业务上可用。

## 检测执行

- `probeCli(command)` 只接受扫描结果里的 `id`；可执行目标取 `wrapper ?? entry`，argv 取条目 `verify`，空数组回退为 `--help`。
- Windows 的 `.cmd` / `.bat` 经 `%ComSpec% /d /s /c` 调用，先 `chcp 65001`；使用 `windowsVerbatimArguments` 保留引号。其他目标直接 `spawn(file, argv)`，不经过 shell。
- 工作目录为 `~/.dsh/bin`；若该目录不存在，退回用户主目录，保证 PATH 上的系统运行时仍可检测。
- 环境继承当前进程，附加 `PYTHONIOENCODING=utf-8`、`PYTHONUTF8=1`。输出先按 UTF-8 解码，出现替换符时尝试 GBK 回退，并去除 ANSI 转义。
- 标准输出与标准错误合并；上限 20,000 字符，超时 20 秒。超时时终止子进程（Windows 使用 `taskkill /T /F` 清理进程树）。
- 返回 `{ ok, code, timedOut, truncated, ms, command, args, output, item }`；`ok` 当且仅当未超时且退出码为 0。
- **信任边界**：`verify` 是本地配置中的受信数据，插件自身不限制参数内容，也不沙箱化子进程。应当只登记只读、快速、无副作用的检测参数。

## 路由与同源围栏

`isTrustedRequest()` 要求：

1. `Host` 可解析且主机名为 `localhost`、`127.0.0.1`、`::1` 或 `*.localhost`；
2. `Sec-Fetch-Site` 不是 `cross-site`；
3. 若存在 `Origin`，其 `host` 必须与 `Host` 相同；不存在 `Origin` 时放行（同源导航、本机非浏览器客户端）。
4. 写入 `nosniff`、`no-referrer`、`no-store`。

| 路由 | 方法 | 成功响应 |
|---|---|---|
| `/cli-connector/api/list` | GET / HEAD | `scanClis()` 结果 |
| `/cli-connector/api/probe` | POST | `{ ok: true, result }`；未知命令 404，运行失败与其它异常 500 |
| `/cli-connector/api/reveal` | POST | `revealCli(command)`：`{ ok, target }` |

其他方法返回 405，未知后缀 404。请求体上限 64 KiB 且必须是 JSON 对象。

## 定位与平台差异

- Windows：`explorer.exe /select,<target>`；目标不存在时打开 `~/.dsh/bin`。
- macOS：`open <目录>`；Linux：`xdg-open <目录>`。POSIX 分支打开的是目标所在目录，不保证选中文件。
- 扫描 `~/.dsh/bin` 时只收录 `.cmd`、`.bat`、`.exe` 或无扩展名文件；`.sh` 等带其它扩展名的包装器不会自动收录。Windows 风格转发目标解析只识别带盘符的引号绝对路径；其他平台请在 `entry` 显式登记。

## 网络与数据

插件不包含遥测、更新检查或外部请求代码；不收集命令输出。所有数据只在 Host 进程与当前本机页面之间传递，命令输出不离开本机。

## 发布前检查

`npm test` 运行 `scripts/smoke.mjs`：校验 Host 导出、公开版空 `BUILTIN`、`SYSTEM` 仅含 `dsh` 与 `node`、`scanClis()` 结构，以及真实调用 `probeCli('node')` 得到零退出码和版本号。`npm pack` 的 `prepack` 会再次执行同一检查。
