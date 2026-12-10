# scene-placement-audit — 场景摆放审计与 keep-out

## 触发
- "位置不对/跟前有啥/摆得太挤"、"随机放置撞建筑"
- 任何 prop 环带/散布放置落地前后

## 前置
- 场景关键占位（建筑 footprint、活动区、相机轨道半径）世界坐标已知
- 放置环带参数（中心/半径/缩放）

## 步骤
1. **占位数学化**：旋转建筑 footprint 转成 diamond/box 判定式（rotY45 →
   |local x|<hx && |local z|<hz，local = R(-θ)·rel）；门前面单独加 box。
2. **随机放置加 keep-out**：拒绝采样（tries 上限 + 池上限 guard），跳过条件 =
   占位判定式 OR 活动区矩形 OR 相机轨道半径环（CAM_PRESETS 的 yaw/pitch/dist
   反推 orbit 半径，特例机位正脸回避）。
3. **循环头自检**：拒绝采样循环用 `for (tries=0; tries<N && placed<M; tries++)`；
   漏写成功路径 i++ 会静默放 0 个（实录坑：花簇 60 tries 全 skip 后 i 不递增）。
4. **归属判定不靠单图**：远物视差投影会叠到近景视觉上（远物偏高）；用户报
   "跟前有东西"时用同机位 A/B（flag 隐藏 + re-init + setCam snap）实锤归属，
   再决定挪谁。
5. **挪位后复查三机位**：全景 iso + 特写 close + 战术 tac 各一张。

## 坑清单预检
- 坑 #23 视差投影 ≠ 实际位置
- 循环头漏 i++ → 静默 0 实例（dump dataA 核对）
- 相机 preset orbit 半径内的 prop 会糊特写脸（slice 33 教训）
- 挪 A 撞 B：挪后与既有 prop 距离 ≥1.5 复核

## 验收门
- 页内 dump 实例坐标逐条过 keep-out 判定式；三机位截图房前/路前干净

## 来源索引
- PORTING.md slice 38 实录、U44/U52/U53、坑 #23