# ascope 代码地图

一条命令只走一条执行路径。先判断能否离线完成，再选择会话和窗口，最后才访问页面。新增功能时从命令定义追到具体操作，不需要通读 Electron 适配层。

| 入口 | 职责 | 变更例子 |
| --- | --- | --- |
| `src/cli.ts` | 读取 argv，输出一次结果，保持退出码 | 全局异常处理 |
| `src/core/` | 命令目录、帮助、参数约束、结果协议 | 选项、互斥条件、例子 |
| `src/commands/` | 离线操作、锁与连接的生命周期、命令分发、主机文件读写 | 导出、跨窗恢复、轮询 |
| `src/update/` | npm 来源与版本校验、更新状态、升级互斥 | 全局升级、与用户 Skill 同步 |
| `src/session/` | 应用发现、身份核验、受管进程启动与停止 | 新平台、启动布局 |
| `src/cdp/` | 目标过滤、Socket、超时、传值与固定模块引用 | DevTools 协议变化 |
| `src/advantagescope/` | 页面操作和可离线复用的校验 | 数据采样、视图绑定、布局 |

## 从命令追到行为

- 先在 `core/commands.ts` 按功能组找参数签名和说明。参数解析与帮助共享这份目录。面向用户的改动还要对照 README、Skill 和测试。
- 以 `view apply` 为例，Node 读取配方，校验目标窗口版本，再交给视图模块。视图先捕获当前状态，结合原生控件得到可选项，在副本上计算绑定和设置。预检只返回候选状态。实际写入后回读，失败则尝试恢复并报告恢复结果。
- `layout inspect` 可以离线运行。布局结构校验和页面恢复共用规则，仅在线时检查已安装的资源。多窗锁与回滚由 Node 协调。
- 会话锁在窗口锁之前获取，连接、窗口锁、会话锁依次释放。外接端口没有受管进程的所有权。所有等待共享一次调用的剩余时间。

## 页面代码如何跨进程

普通函数转成字符串会丢失模块作用域。需要导入其他模块的页面操作由 `advantagescope/operations.ts` 显式导出。构建时 esbuild 为每个入口打包浏览器依赖，CLI 只发送所选操作。包内无运行时编译器。页面模块不能依赖 Node 的文件、进程或网络 API。

CDP 只接受内部固定操作。用户的路径、字段和设置作为参数按值传递。页面侧需要原生模块时，由桥接层提供白名单中的引用。简单探针可直接用自包含函数，不捕获外层变量。升级应用时先核实版本探针、引用和原生状态，再跑桌面验证。

## 维护边界

同一模块服务一个变化原因。入口负责串联阶段，具体规则用带意图的函数名，独立定义间留空行。注释说明跨进程限制、短暂覆盖、异步竞态和回滚条件。页面私有对象的动态类型止于适配层，跨层参数用显式类型。单元测试覆盖失败路径，隔离环境执行打包后的入口，桌面套件验证真实调用。

## 常用修改路径

| 任务 | 先看 | 再看 |
| --- | --- | --- |
| 新命令或新选项 | [命令目录](src/core/commands.ts)、[校验](src/core/validate.ts)、[帮助](src/core/help.ts) | [离线和会话入口](src/commands/run.ts)、[分发](src/commands/dispatch.ts) |
| 新的页面操作 | [页面入口清单](src/advantagescope/operations.ts)、[请求](src/advantagescope/protocol.ts) | [构建](scripts/build.mjs)、[独立执行测试](test/renderer.test.mjs) |
| 新增可绑定角色 | [原生类型映射](src/core/catalog.ts)、[控件与选项](src/advantagescope/view/schema.ts) | [绑定规则](src/advantagescope/view/bindings.ts)、[布局状态](src/advantagescope/layout/tab-state.ts) |
| 修改视图事务 | [快照和草稿](src/advantagescope/view/draft.ts)、[编辑](src/advantagescope/view/edit.ts) | [提交与回滚](src/advantagescope/view.ts) |
| 日志未就绪 | [源切换](src/commands/source.ts)、[状态](src/advantagescope/status.ts) | [字段加载](src/advantagescope/data/load.ts)、[批量采样](src/advantagescope/data/sample.ts) |
| 连接和实例问题 | [身份](src/session/owner.ts)、[启动](src/session/launch.ts) | [目标发现](src/cdp/discovery.ts)、[协议](src/cdp/client.ts) |

运行 `npm run build` 生成 Node 模块和独立页面函数。单独运行 tsc 只能得到前者。用 `npm run format` 整理源码和测试，CI 执行 `npm run format:check`。独立页面测试验证传输边界，真实应用中的私有接口由桌面测试验证。
