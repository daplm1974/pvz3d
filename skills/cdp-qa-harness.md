# cdp-qa-harness — CDP 探针与截图验收链路

## 触发
- "截图验收/探针/页内查询"、"浏览器里看状态"

## 前置
- 宿主页面以 CDP 端口开放（如 9224）；node ≥18（全局 WebSocket + fetch）
- 宿主持久化渲染循环（rAF 活着）

## 步骤
1. **文件式探针**：qa/probe_*.js 写盘再 `node` 跑；不内联超长 -e（转义地狱）。
2. **连接模板**：`fetch('http://127.0.0.1:<port>/json/list')` → 选
   `type==='page' && url.includes(<tag>)` → new WebSocket(webSocketDebuggerUrl) →
   Runtime.enable (+Page.enable/Log.enable)。
3. **eval 模板**：Runtime.evaluate returnByValue；Promise.race 20s 超时防挂死；
   复杂返回走 JSON.stringify 包一层。
4. **重载轮询**：Page.reload{ignoreCache} → 轮询 `!!(window.X && window.X.__HOOK)`
   至 boot 完成（≤20s）。
5. **取图唯一合法路径**：页面内 pushShot(name) → 本地 cap 服务（如 9226）落盘
   qa_out/<name>.png。**CDP 批量截图会杀死渲染器**（宿主实录）——禁 Page.captureScreenshot 循环。
6. **页内诊断钩子**：包装目标函数（读 getError before/after、记录调用参数）；
   dump 实例 buffer 核对放置数；同机位 A/B（flag 开关 + re-init + setCam(snap)）
   做归属判定。
7. **重 init 必带 step**：PV 类场景 re-init 后先 step(2) 再 pushShot，否则拿到
   stale frame。

## 坑清单预检
- 批量 captureScreenshot 杀渲染器
- 不 reload 的探针读到的可能是旧 bundle（sha 对照意识）
- re-init 后相机/帧状态重置：A/B 必须同机位 snap
- getError 会清队列：before/after 成对读才有归因意义

## 验收门
- 探针 0 TIMEOUT；截图 sha 与期望场景一致；渲染循环存活（连续两帧 push 都 true）

## 来源索引
- PORTING.md §5 验证与 QA 基建、坑 #23 归属法