# 桌面平台兼容与 MIT 分发

2026-12-16 · r1 · 用户要求覆盖 Windows、Linux、macOS，许可证改为 MIT。初版 spec 和报告记录当时的验收环境。本次扩展不改变命令、数据协议和 AdvantageScope 版本检查。

- 以 AdvantageScope 3f064a6 的 .github/workflows/build.yml 和 src/hub/hub.ts 为依据。识别三种系统的 Electron 包、WPILib 可执行文件和日志路径。保留显式路径优先、多安装报错以及安装完整性检查。
- 将系统目录、可执行文件和进程身份检查集中到 session 层。保持 macOS 现有会话可用。启动时隔离临时目录，无法确认进程身份时拒绝接管或停止。外接模式仍只对回环端口与 Hub 页面生效。
- 更新 README、skill、发布说明及 MIT 许可。三平台 CI 验证单元测试、构建、安装、CLI 版本、许可证和 skill 内容。用本机应用和样例日志回归真实桌面流程，区分 CI 与桌面覆盖。
