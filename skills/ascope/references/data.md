# 时间和数据

以下示例均沿用当前会话，按实际日志替换键和值。

```sh
ascope source status --json
ascope data list --match Auto/Result --json
ascope data series /RealOutputs/Auto/Result --from 0 --to 60 --json
ascope time seek 30
ascope data get /RealOutputs/Auto/Result --at 30 --json
ascope time range 20 40
ascope time play --speed 0.5
ascope time pause
```

- 默认时间从本次查询时数据源的起点算秒。`--absolute` 使用 AdvantageScope 原始时间。实时缓存的起点可能移动。区间为闭区间，只返回其中发生的变化，未发生变化时用 get 查保持值。不要把变化点数量当成采样频率。
- get 缺省取游标处的值，空闲时取最后值。NO_SAMPLE 表示首个值还没发生。DATA_NOT_READY 表示无法确认解码，不能据此推断数据为零。列表或区间有 truncated 时用 `--offset` 和 `--limit` 继续。
- 从原始结构键开始执行 `data get` 触发解码，再用 `data list --match` 查本次生成的子字段，例如 `/translation/x`。托管实例按需短暂建表。外接实例需要用户允许新增表格时才用 `tab add table` 和 `view bind "$KEY" --as column`，用后按返回的 UUID 清理专用页。
- 历史日志常见 /RealOutputs、/ReplayOutputs。NT4 可能出现 NT:/AdvantageKit/RealOutputs，始终使用应用返回的原键。实时用 `time follow`，连续观测时保持已绑定的列。断连时留在画面里的旧值不代表当前状态。搜索超时后检查 source status，用 `source disconnect` 停止当前 CLI 连接。

## 比较、观察与导出

- 一次加载多份历史日志用 `source open a.wpilog b.wpilog`，已有日志需要保留时用 `source add b.wpilog`。先查 `source list --json` 的 sources 数组。一次打开时往往有 /Log0 和 /Log1，追加时原来源可能没有前缀。以 `data tree` 和 `data describe KEY` 为准。
- 同刻查询用 `data sample KEY1 KEY2 --at 30 --json`，检查各键采样时刻和 reason。查使能、自动与手动区段用 `time segments`，它返回绝对秒。`time step -1` 按应用周期向前查一帧，需要先暂停定位。`time preview 30` 和 `time preview --clear` 仅改变预览。
- 实车先用 `source connect --address HOST --mode nt4 --dry-run --json` 或 `source connect --mode nt4-systemcore --systemcore usb --dry-run --json`。仅在目标与用户授权对应时去掉 --dry-run。不确定地址时先查 `prefs get robotAddress` 和 `prefs get systemcoreStaticAddress`。`source sim` 只走本机回环。禁止把仿真请求升级为实车连接。
- 观察结束后按任务要求保留或断开。`source disconnect` 只停止当前 CLI 发起的连接。超时后可能仍在搜索，检查 `source status`。断开后旧画面和缓存不代表实时状态。`source reconnect` 会重新连接上次目标，先用 --dry-run 核对。
- 导出用 `data export out.csv --format csv-table --prefix /Drive --sampling fixed --period-ms 20 --timeout 60000`。重复 --prefix 可选多组。其他格式有 csv-list、wpilog、mcap。可见时间段不会裁剪导出范围。实时低带宽源可能不完整，保留 warnings。
