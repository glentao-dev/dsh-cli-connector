/**
 * CLI 连接器的内置登记表与分类。
 *
 * 公开发行版不内置任何个人命令。连接器会自动扫描 ~/.dsh/bin；若要让命令
 * 显示标题、说明、分类，或为「检测」按钮指定参数，在
 * ~/.dsh/cli-connector.json 里登记（示例见 examples/cli-connector.example.json）：
 *
 * {
 *   "hidden": ["node"],
 *   "commands": {
 *     "mycli": {
 *       "title": "我的工具",
 *       "description": "一句话说明",
 *       "category": "dev",
 *       "entry": "C:\\path\\to\\mycli.py",
 *       "usage": "mycli --help",
 *       "verify": ["--help"]
 *     }
 *   }
 * }
 *
 * verify 是「检测」按钮实际执行的参数；请只登记只读、快速、无副作用的参数。
 */

export const CATEGORIES = [
  { id: 'model', title: '模型与推理', order: 10 },
  { id: 'doc', title: '文档与办公', order: 20 },
  { id: 'editorial', title: '编辑与出版', order: 30 },
  { id: 'bid', title: '工程与标书', order: 40 },
  { id: 'data', title: '数据与网盘', order: 50 },
  { id: 'knowledge', title: '规范与技能', order: 60 },
  { id: 'media', title: '视频与媒体', order: 65 },
  { id: 'dev', title: '研发与工具', order: 70 },
  { id: 'python', title: 'Python 环境', order: 80 },
  { id: 'runtime', title: '系统运行时', order: 90 },
];

/**
 * 包装器里会出现的解释器；解析「目标入口」时跳过它们。
 * 只用于兜底解析，登记过的命令以 entry 为准。
 */
export const INTERPRETERS = [
  'python.exe',
  'python3.exe',
  'node.exe',
  'cmd.exe',
  'powershell.exe',
  'pwsh.exe',
];

/**
 * 可通过用户配置覆盖的通用内置登记。
 * 公开版保持为空：不假设使用者安装了任何第三方 CLI。
 */
export const BUILTIN = {};

/**
 * 系统运行时：不在 ~/.dsh/bin，从 PATH 解析。
 * 只列 DSH 自身和它依赖的 Node.js，避免把系统目录塞满列表。
 */
export const SYSTEM = {
  dsh: {
    title: 'DeepSeek Harness',
    description: 'DSH 命令行入口：启动、导出配置、管理 profile。',
    category: 'runtime',
    usage: 'dsh --help',
    verify: ['--help'],
    order: 10,
  },
  node: {
    title: 'Node.js',
    description: '插件与 CLI 的 Node 运行时。',
    category: 'runtime',
    usage: 'node --version',
    verify: ['--version'],
    order: 20,
  },
};
