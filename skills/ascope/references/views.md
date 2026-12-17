# 配置视图

先查键和结构类型。以下环境变量代表从命令结果中选择的键、名称和 ID。

```sh
ascope tab add graph --title "Drive"
ascope view bind "$SPEED" --as left
ascope view bind "$CURRENT" --as right
ascope view bind "$PHASE" --as discrete
ascope tab add field2d
ascope view bind "$POSE" --as robot
ascope tab add field3d
ascope view options --json
ascope view field --game FRC:Axes
ascope view bind "$POSE" --as robot --model "$MODEL" --json
ascope view bind "$COMPONENTS" --as component --parent "$ROBOT_ID" --json
ascope view show --json
ascope view bind "$TARGETS" --as vision --parent "$UPDATED_ROBOT_ID" --json
```

取机器人条目的 id 作为 parent。每次结构变化后从 bindings 重新取 ID。组件为机器人相对位姿，视觉目标是否显示不说明定位是否接受观测。已绑定的结构可用 `view hide ID`、`view show-item ID` 和 `view remove ID` 调整，先移除子项再移除父项。

道具需要支持对应 variant 的场地。用 `view field --game "$FIELD"` 后再次 `view options`，确认有 Fuel 等选项，再 `view bind "$PIECES" --as game-piece --variant Fuel`。道具用场地坐标，无 parent。Axes 不提供 Fuel。

布局用 `layout save "$FILE"` 保存当前 Hub，再用 `layout load "$FILE"` 替换同版本单 Hub 视图。布局不包含源日志和游标。变更前保留需要的布局，恢复后用 snapshot 和 view show 检查。

## 选页和读结果

`view show` 读取设置和绑定，`view options --key KEY` 读取可选角色、样式与父项要求，`view read --json` 获取当前结果。跨页用 --tab UUID。改属性用 `view set --set KEY=VALUE`，改一条绑定用 `view edit ID --set KEY=VALUE`。方向等枚举先查看选项。重排用 `view move ID --before OTHER`，父项会携带子项。只有用户要求清空时才用 `view clear --all`。

- 底盘用 `tab add swerve`，给目标与实测的模块速度分别 `view bind KEY --as module-velocities --set "color=#0000ff"` 和 `--set "color=#ff0000"`。航向用 `--as rotation`。核对 arrangement 和单位。ModulePositions 无法作为速度输入。
- 手柄用 `tab add joysticks` 和 `view set --set "slot0=Generic Joystick"`。将按钮与底盘对照时用相同 --at 秒，核对槽位 configured 与 available。
- Table 添加 column 后用 --limit 和 --offset 翻页。Console 绑定 message，用 `view set --set "filter=!debug" --set highlight=true`，`view export console.txt --filtered` 仅保存筛选行。`view jump 10` 滚动当前页，`time seek 10` 改变选中时刻。
- Mechanism 绑定 mechanism。Points 的分离数组使用 plus-split 等父项和 component 子项。Metadata 是单例，`view read --match ProjectName --source real` 按键名和来源筛选。
- 本地视频由用户选择。仅在明确请求交互时运行 `video open --interactive`。`video status` 确认就绪，`video sync lock` 将当前帧绑定到选中日志时刻。独立逐帧前用 `video sync unlock` 和 `video pause`。布局恢复后需要重新加载视频。

## 批量配置统计页

先用 `tab add statistics`，核对字段为数字。下例比较两份日志的电压，按真实前缀替换。

```json
{
  "version": 1,
  "type": "statistics",
  "settings": {"timeRange":"visible","rangeMin":0,"rangeMax":5,"stepSize":0.1},
  "bindings": [
    {"ref":"base","key":"/Log0/Drive/State/BatteryVolts","as":"reference"},
    {"parent":"base","key":"/Log1/Drive/State/BatteryVolts","as":"absolute-error"}
  ]
}
```

把配方保存为本地 JSON，先 `view apply recipe.json --dry-run --json`，取 data.revision。用 `view apply recipe.json --if-revision TOKEN` 合并。若 GUI 已改变则重新读取，不能移除版本校验强行覆盖。随后用 `view read --json` 比对指标、样本数和直方图。

## 工作区

`window list --all` 识别卫星窗，`window popout --tab UUID` 要求先选中该页。多个窗口用 `layout save workspace.json --all-windows`。`layout inspect workspace.json` 可离线查看内容。恢复卫星窗及窗口位置用 `app start --session NEW --layout workspace.json` 打开全新受管会话，原会话保持运行。就地替换单窗或同数量 Hub 前先 dry-run。不要关闭用户在看的窗口。遇到 queuedCameras 时选中相应 3D 页再用 view show 检查相机。
