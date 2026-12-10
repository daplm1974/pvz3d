# deterministic-build-gates — 确定性构建与门禁

## 触发
- "构建/门禁/产物校验"、"改完 src 怎么验"

## 前置
- 宿主 build 脚本（python concat：src/* 按固定序拼进单文件 index.html）
- 宿主 gate 脚本（断言 + perf）

## 步骤
1. **唯一产物入口**：只改 src/，永不手改 index.html；改完跑 build。
2. **确定性校验**：build 两次 sha256 必须相同（`build.py --check` 或手比 sha）；
   不同 = 有非确定源（时间戳/随机序/平台行尾），先修再谈验收。
3. **静态门**：`node --check src/*.js` 全过。
4. **动态门**：boot 探针 0 error → 断言 gate 0 fail → perf gate（负载帧 ms < 阈）。
5. **sha 留档**：每轮回报带 bundle sha + 字节数，回滚有据。
6. **gate 不过不回报完成**：FAIL 行必须贴原文排查，禁止降断言凑绿。

## 坑清单预检
- CRLF/LF 混入 → sha 漂移（build 统一 LF）
- 产物含旧代码：grep 产物确认新串在 bundle 里再下结论
- perf gate 阈值是负载场景（满植物+僵尸），空场景数字不作数

## 验收门
- sha 双跑一致；node --check 全过；gate 全绿含 perf；回报带 sha

## 来源索引
- PORTING.md §5；宿主 scripts/build.py + run-gates.bat（49 断言 + perf）