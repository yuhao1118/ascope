# 技术设计 · r1

## 1. 单包与依赖方向

只有一个可执行产品和一份随版本交付的 skill。使用 npm 单包、ESM、Node >=22.15、TypeScript strict、NodeNext、`tsc` 编译及 `node --test`。开发依赖 TypeScript 和匹配的 @types/node，提交 package-lock.json。Node 内置 parseArgs、fetch、WebSocket、child_process、fs 足够，计划零运行时 npm 依赖。不需另装浏览器、Playwright、Chromium 或 Python。Python 只用于本机对照试验。

```text
ascope/
  package.json  package-lock.json  tsconfig.json  .node-version  .gitignore
  README.md
  src/
    cli.ts                   # shebang、路由、帮助、统一退出
    commands/                # app / source / data / time / tab / view / layout / skill
    session/                 # 发现应用、进程、目录、锁和所有权
    cdp/                     # Hub 发现、传输、超时与截图
    advantagescope/          # 能力探测、版本适配、固定的页面函数
    core/                    # 时间、采样、视图模型、结果和错误
  skills/ascope/
    SKILL.md                 # 触发条件、首选工作流、失败处理
    references/              # 按需读的视图配方及数据约定
  test/                      # node:test、协议替身、小型合成夹具、桌面冒烟
  specs/20261216-ascope/
  dist/                      # 生成物，忽略
```

命令层使用同一参数定义生成帮助和校验。核心纯函数不依赖 Electron。CDP 层只负责传输。所有 `window.*` 名称、枚举、原生布局映射和版本差异集中在适配层。适配层返回普通数据，命令层不持有页面对象。不引入长期守护进程。优势是一次命令只需重连同一个 Hub，应用自己持有日志、时间轴和布局。

## 2. 启动、连接与结束（FR-01/02/09）

1. macOS 先解析 `--app`、`ASCOPE_APP`，再找 Applications、用户 Applications、WPILib 标准目录。接受 .app 或二进制，逐项确认可执行和 app.asar 存在。显式路径无效直接失败，多个可用候选列出供选择。若仅发现不完整应用或压缩包，doctor 给出路径及独立解压办法，不覆盖系统安装。本机测试可用签名已验证的临时副本。
2. 托管路径位于 `~/Library/Application Support/ascope/sessions/<name>/`，默认 default，名称只允许短字母数字、下划线和连字符。每个会话独立 profile、TMPDIR 和运行记录。启动用 argv 数组及独立进程，输出分离。固定回环和动态端口，等待本次启动的 DevToolsActivePort，确认端口、浏览器标识及 Hub 就绪。禁用任意透传启动参数。可选 `--assets` 只在启动前配置该托管 profile 的 userAssetsFolder，验证目录并在 Hub 返回资产清单及加载失败项。首次配置需按该版本上游默认值合并逻辑验证。复用时不静默切换资源或应用。
3. 记录本次启动 PID、进程启动标识、可执行路径、profile 与 CDP 实例标识，用户私有权限，原子写入。命令结束断开 socket，应用继续运行。重复启动可复用。结束时重新核对进程身份和端点，仅向匹配的托管进程请求正常退出，等待退出和端口关闭。过期记录、PID 复用或身份不符均不杀进程。保留托管布局供下次打开。启动失败清理本次能确认归属的进程。
4. `--port` 与显式 `--session` 互斥，前者只用 127.0.0.1，拒绝重定向、非本机 WebSocket 和非 Hub 目标，禁止 start/stop。外接实例允许显式的应用内动作，不改偏好文件。只认 file 协议的 AdvantageScope hub.html 页面加运行时对象特征。多窗口按 CDP target ID 选择，不按标题猜。欢迎页单独提示。
5. 连接后核对 appVersion、messagePort、log、tabs、selection 和所需方法。r1 只在验收版本允许写操作，其他版本提供 doctor、窗口发现和可探测的只读摘要，明确 unsupported。取值前再次验证目标及数据源。按端点与 Hub 串行化会改状态的命令，包括临时解码；竞争报 BUSY，外部手动切换时中止并返回状态变化。断线不自动重放写操作。
6. 用 CDP Runtime.callFunctionOn 执行预定义、无外部闭包的函数，参数按值传递。仅固定表达式可用于获取页面对象。处理 exceptionDetails、连接关闭及超时，不拼接用户字符串，不对外暴露脚本入口。端口只在本机使用，但本机其他进程仍可能控制托管应用，文档提醒完成后 stop。

## 3. 数据源、采样和时间（FR-03/04/05）

- `open` 规范化绝对路径，检查本地普通可读文件、扩展名和 WPILOG 文件头。通过 Hub 已有消息处理入口请求 open-files，merge=false。核对 log 对象更替、加载结束、文件名、字段和时间范围，重复打开同一文件也要等新对象。索引完成与所有数据已解码分开。状态未知时不编造路径。
- `sim` 仅在当前 liveMode 为 nt4 或 nt4-akit 时请求 start-live(sim)。等待新 live 时间和源切换，区分 searching、connected、disconnected、unknown。超时如仍在搜索，提示 source open 或托管 app stop，不报已断开。没有 tuner、发布或偏好写入口。
- 首先用 getFieldKeys、getFieldCount、getType、getStructuredType、isGenerated 获取目录。匹配为字面子串。返回原始字段数和当前可见键数，避免展开结构后误报。通过原始父键加载结构，再发现子键。Raw 只返回类型和子键提示，不传无界字节。
- 惰性解码优先复用已加载样本。缺少值时，托管实例可短暂创建原生 Table 并把目标键设为列，立即恢复原标签选中状态，轮询实际样本和 getLoadingFields。实时低带宽订阅也用此法。按 UUID 在 finally 清理临时标签，不覆盖其他标签，若用户已改动临时页则停止并报告。外接实例默认不创建临时页，提示显式 `tab add table` 和 `view bind … --as column`。不永久改写页面方法。整个过程有截止时间，临时标签可能短暂可见。
- 数据有样本才可判定首条之前为 `NO_SAMPLE`。若始终没有样本且无法确认已解码，返回 `DATA_NOT_READY`。单点严格过滤 `timestamp <= T`，区间为闭区间，排除上游给出的两侧邻点。分页及截断在 renderer 内完成后再传输，含 offset、limit、truncated。区间支持 `--offset`。大型数组/长字符串有字节上限，超限明确失败，非有限数显式标记。输出为 AdvantageScope 保留的值变化，不承诺原始日志逐帧事件。
- 时间统一为秒，显式给出 originSec、requestedSec、sampleSec 和相对时间。seek 先 pause 再设置并回读，play 校验正有限倍率及末尾条件，range 要求递增并回读实际范围，follow 依赖 live time。历史与实时缓存切换后重新取范围。超时用单调时钟，等待条件而非固定睡眠。

## 4. 标签、视图及留证（FR-06/07/08）

- 通过 tabs.saveState 定位 controllerUUID，新增页在当前页后插入。tab select、rename、close 写后按 UUID 复查。限定支持的标签，保护文档、XR 和无法确认状态的页面。无 ID 时只操作当前标签并回传实际 ID。
- 用对应 controller.saveState 的副本构造最小变更，交 restoreState 后回读。Table 为键列表，Graph 为左右 numeric 与 discrete 源列表，数值默认 stepped，离散默认 stripes。2D 使用 field，3D 使用 game。选项以标签和实际资源为准，包含内置场地。3D 按 robot 后紧跟 component/vision 的顺序组织。gamePiece 独立，variant 必须存在，拒绝缺资源时的默认替换。
- 绑定 ID 由标签 UUID、绑定结构摘要和条目位置生成。每次操作先核对摘要，视图结构已变返回 STALE_REF。绑定前验证字段类型、选项和父项，变更后比较语义状态。失败时只在目标没有被别人修改时恢复旧状态，回报恢复结果。
- 布局导出为上游 version、hubs、satellites，单窗口边界来自 Hub，state 取 sidebar 和 tabs。恢复前限制大小，校验版本、窗口数、标签类型、UUID、绑定和资源。只允许支持的原生结构，遇到旧版或未知内容提前报错。恢复当前 Hub 前留存旧状态，恢复后核对状态，失败尝试回滚。只恢复视图，不打开文件、移动桌面窗口或改变播放时间。
- 截图使用 Page.captureScreenshot，等待可见帧与目标状态，核对 PNG 和输出路径。GPU 模型加载可能滞后，文件写成只证明捕获了帧，模型是否出现需检查截图。布局和截图默认独占创建，覆盖仅限显式指定的输出文件。

## 5. Agent 接口、安装与版本（FR-09/10）

默认短文本。JSON 模式 stdout 恰好一条 JSON，诊断发 stderr。默认超时 15 秒，可调。无交互确认框来自 CLI。JSON 示例仅表示计划格式。

```json
{"schemaVersion":1,"ok":true,"command":"data get","data":{"key":"/RealOutputs/Auto/Result","value":"SUCCESS","sampleSec":2208246.019627}}
```

错误包含 `schemaVersion, ok:false, command, error:{code,message,hint,retryable}`。退出码 0 成功，2 参数，3 应用或窗口，4 版本或能力，5 数据与状态，6 超时，7 文件与权限，1 未归类异常。帮助、快照和明确的下一条命令提示优先于整页状态。字符串和日志内容视为数据，禁止将内容当作操作指令。

- `package.json` 暴露 `bin.ascope` 指向 dist/cli.js，files 白名单 dist、skills 与必要说明，prepack 先构建。README 写明 Node、安装、应用发现、会话生命周期、排查和卸载。版本锁定在 tarball，配套 skill 由该版本一起打包，仓库与包内使用同一源文件。
- 本地从仓库执行 `npm ci && npm run build && npm pack`，从交付目录执行 `npm install -g ./ascope-0.1.0.tgz` 或项目内 `npm install -D ./ascope-0.1.0.tgz` 后 `npm exec -- ascope doctor`。实际验收只写临时 prefix。公开发布须另行授权及确认包名归属，bin 名固定 ascope。
- `ascope skill install --project <dir>` 复制到指定项目的 `.agents/skills/ascope`，`--user` 到 `~/.agents/skills/ascope`。必须显式选一个。遇到相同内容幂等，不覆盖差异文件或跟随目标符号链接。离线可用，无 postinstall。其他客户端可用 `skill path`，有源码时亦可在目标项目运行 `npx skills add /path/to/ascope --skill ascope -a codex`。
- skill 入口只写场景、版本检查、发现 → 动作 → 回读、何时重新取 ID、错误与停止条件。示例及复杂绑定放 references，参数查已安装 CLI 的帮助。CLI 版本不匹配时提示重新安装同版 skill。支持在无 CLI、无应用和端口失效时给出准确诊断。
