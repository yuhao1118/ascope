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
- 历史日志常见 /RealOutputs、/ReplayOutputs。NT4 可能出现 NT:/AdvantageKit/RealOutputs，始终使用应用返回的原键。实时用 `time follow`，连续观测时保持已绑定的列。断连时留在画面里的旧值不代表当前状态。搜索超时后检查 source status，换成本地日志或结束托管实例才能停止搜索。
