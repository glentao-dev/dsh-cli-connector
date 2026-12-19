# CLI 连接器 · dsh-cli-connector

[![DSH](https://img.shields.io/badge/DSH-%5E0.3.0--rc.4-2e7cf6)](https://github.com/deepseek-ai) [![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

DeepSeek Harness（DSH）的 CLI 连接器插件：把本机 `~/.dsh/bin` 下的命令行包装器收进侧栏，像 MCP 连接器一样分组浏览、查看转发目标、执行登记过的只读检测、复制推荐用法。

- **侧栏入口**：Plugins 之外的独立侧栏入口「CLI 连接器」，打开主区面板。
- **命令一览**：自动扫描 `~/.dsh/bin`，也解析 PATH 上的 `dsh` 与 `node`。
- **目标检查**：显示包装器路径、实际转发的脚本或可执行文件，以及目标是否存在。
- **只读检测**：按登记表里的 `verify` 参数运行命令，回显退出码、耗时与输出；不提供任意命令输入框。
- **复制与定位**：复制推荐用法，在资源管理器（macOS 为 Finder，Linux 为默认文件管理器）中定位包装器。
- **可配置**：在 `~/.dsh/cli-connector.json` 中隐藏、追加或覆盖命令。

> 界面目前为简体中文。公开发行版不内置任何个人命令、账号、令牌或本机路径。

## 安装

需要 DeepSeek Harness `^0.3.0-rc.4`（在 `0.3.0-rc.4` 上开发与测试）。插件没有运行时第三方依赖，也没有构建步骤。

**DSH Desktop**：打开 **Plugins → Add plugin**，粘贴下面的 GitHub 安装地址（或 Release 的 `.tgz` 地址），确认来源后启用。

```text
github:glentao-dev/dsh-cli-connector
```

**命令行（web profile）**：

```sh
dsh plugin --profile web add github:glentao-dev/dsh-cli-connector
```

桌面版使用自己的 profile，安装后刷新或重启 DSH，侧栏会出现「CLI 连接器」。也可以从 [Releases](https://github.com/glentao-dev/dsh-cli-connector/releases) 下载预打包的 `.tgz`。

## 使用

### 1. 自动发现

打开侧栏「CLI 连接器」。插件列出 `~/.dsh/bin` 中扩展名为 `.cmd`、`.bat`、`.exe` 或无扩展名的文件。没有登记的包装器也会显示（标记为未登记），不会静默隐藏；其转发目标从包装器内容尽力解析，检测参数默认为 `--help`。

### 2. 用配置补充说明和检测参数

写 `~/.dsh/cli-connector.json`（Windows 为 `%USERPROFILE%\.dsh\cli-connector.json`），无需重启 DSH，重新打开面板或刷新即可。完整示例见 [examples/cli-connector.example.json](examples/cli-connector.example.json)。

```json
{
  "hidden": ["node"],
  "commands": {
    "mycli": {
      "title": "我的工具",
      "description": "一句话说明这个 CLI 做什么。",
      "category": "dev",
      "entry": "%USERPROFILE%\\dsh-cli\\mycli\\main.py",
      "usage": "mycli --help",
      "verify": ["--help"]
    }
  }
}
```

| 字段 | 说明 |
|---|---|
| `hidden` | 要隐藏的命令名数组，对扫描结果、内置项和用户追加项都生效。 |
| `commands.<name>` | 以包装器文件名为键，例如 `mycli.cmd` 对应 `mycli`。 |
| `title` / `description` | 面板显示的名称与说明。 |
| `category` | `model` `doc` `editorial` `bid` `data` `knowledge` `media` `dev` `python` `runtime`；未知值归入「其他」。 |
| `entry` | 实际目标脚本或可执行文件。可写绝对路径、相对包装器的路径，或 `%VAR%` 环境变量；省略时尝试从包装器文本解析。 |
| `usage` | 「复制命令」按钮复制的文本。 |
| `verify` | 字符串数组，是「检测」按钮执行的参数。请只登记**只读、快速、无副作用**的参数。 |
| `order` | 同分类排序权重，越小越靠前。 |

没有对应包装器的用户追加项也会列出并标记为缺失，便于发现配置写错。`commands` 可以覆盖内置的 `dsh`、`node` 系统项（包括 `verify` 和 `hidden`）。

### 3. 面板操作

- **搜索 / 分类筛选 / 状态筛选**：快速定位命令。
- **展开行**：查看包装器、入口、来源、检测参数。
- **检测**：运行 `verify`；超时 20 秒，输出上限 20,000 字符，失败时仍显示退出码与输出。
- **复制命令**：写入系统剪贴板。
- **打开位置**：在文件管理器中选中包装器；不存在时打开 `~/.dsh/bin`。

## 边界与注意事项

- 插件自身不写 CLI 的配置，不安装依赖，不修改被登记的 CLI，也不发起网络请求。
- 「检测」会**真实执行**登记表中该命令的 `verify` 参数（或未登记时默认的 `--help`）。子进程以当前用户权限运行，插件不对其输出或副作用做沙箱隔离；只登记你信任的命令与只读参数。命令输出会显示在面板中，并原样回传给本机浏览器页面。
- 三个 Host 接口只接受回环地址上的同源请求（检查 `Host`、`Origin` 与 `Sec-Fetch-Site`），不接收任意可执行文件路径或任意命令行。
- 「记录存在」只代表包装器 / 入口文件存在；业务是否可用以实际检测输出为准。
- Windows 是主要验证平台。macOS / Linux 可列出并运行无扩展名包装器与 PATH 运行时，但 Windows 批处理的转发目标解析逻辑不适用于 POSIX shell 包装器，此时请在 `entry` 中显式登记目标。
- 读取 `~/.dsh/cli-connector.json` 失败或 JSON 无效时，按空配置处理（只影响说明与检测参数，不执行配置内容）。

## 接口

| 方法与路径 | 作用 |
|---|---|
| `GET /cli-connector/api/list` | 扫描并返回分类、命令、路径、状态与检测参数。 |
| `POST /cli-connector/api/probe` `{ "command": "id" }` | 按登记表参数执行只读检测并返回 `{ ok, result }`。 |
| `POST /cli-connector/api/reveal` `{ "command": "id" }` | 在系统文件管理器中定位。 |

请求体上限 64 KiB。`command` 必须是扫描结果中的 `id`。

## 开发

```sh
npm test          # 语法检查 + 冒烟：扫描登记表、解析 node、真实执行 node --version
npm pack --dry-run
```

仓库布局：

```text
index.js            Host 半：注册三个 loopback 同源接口
client.js           浏览器半：侧栏入口与主区面板
lib/registry.js     分类、空的内置登记表、系统运行时
lib/scan.js         扫描、目标解析、受限检测、文件管理器定位
locale/             英文与中文插件元数据
examples/           用户配置示例
scripts/smoke.mjs   发布前冒烟
docs/DETAIL.md      实现细节
```

## 许可证

[MIT](LICENSE) © 2026 glentao-dev
