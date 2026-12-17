# 分发 Skill 的维护

skills/ascope/ 是安装给使用者的内容。SKILL.md 保留适用条件、首个调用和常见路径，细节按需链接到 references。仓库开发流程留在 [开发文档](../README.md)。

改动时逐项对照构建后的 --help、JSON 结果和权限边界。核对示例中的参数顺序、引用来源、失败后的恢复操作和版本。按 [安装包验证](verification.md) 检查临时用户目录里安装的完整副本，避免覆盖用户已有 Skill。
