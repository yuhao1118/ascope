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
