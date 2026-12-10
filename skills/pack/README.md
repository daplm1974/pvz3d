# 核心视觉移植包（自包含：逐字源码内联，不依赖 HPT 仓库在场）

配套方法层：../README.md + ../hpt-port-workflow.md + ../hpt-content-catalog.md。
本包 = 料体：每个文件一段 HPT 逐字源码 + 宿主适配注记 + 验收门。
干净项目里带着本目录即可复刻，无需 Hillpasstrail-main 源码。

**来源仓**：https://github.com/MatikaneMeika/Hillpasstrail （public，
**AGPL-3.0**，main 分支）。2026-12-10 校验：本地 D:\xx\Hillpasstrail-main
与远端 src 14 文件 + index.html/README/AGENTS/LICENSE 逐字节一致。
别机器上 catalog/pack 的行号指针可解析到该 repo。
**许可提醒**：本包内联了该 AGPL 代码——宿主项目若公开分发，须同许可
（AGPL-3.0）或保持私有；pvz3d 当前为 public，发布前须处置（加 LICENSE
或转 private），二选一，登记在案。

## 包内文件
| 文件 | 内容 | 源范围（留档） |
|---|---|---|
| 01-weather-presets.md | 9 档动态天气整表 + 应用规则 + 字段契约 | glsl_common.js:30-197/254-256 |
| 02-bridge-kit.md | 桥结构 kit 全段（桥台/拱/桁架/栏杆/lantern/伸缩缝）+ palette | track_ground.js:2517-2666 |
| 03-tuft-flora.md | 花簇/蕨 rosette 几何 + tuft 实例 VS/FS  palette | blades_flowers.js:54-156/302-350 |
| 04-texgen-sobel-masonry.md | sobel 法线生成器 + 1024px 花岗岩 ashlar PBR | textures.js:31-55/666-775 |
| 05-post-filter-chain.md | ACES + 6 滤镜 grade + 暗角 + 暂停 bokeh | frame_post.js:643-689 |

## 在新项目里怎么用（提示词模板）
1. 选料：读 ../hpt-content-catalog.md 定单元 → 打开对应 pack 文件。
2. 移植：按 ../hpt-port-workflow.md 七步；pack 里"宿主适配注记"逐条过。
3. 验收：pack 每文件末尾验收门 + ../cdp-qa-harness.md 取图链路。
4. 登记：回写宿主自己的 PORTING.md（recipe + 偏差），别只留代码。

## 宿主适配通检（每包都要过）
- [ ] 宿主 FS 是否有 atlas boost/gamma 链？有 → 颜色数值先过算式（坑 #22）
- [ ] 宿主 attr 布局 loc 分配？与源差位 → 重指（坑 #20）
- [ ] 宿主精度限定语句？跨 stage 同名 uniform → 先查 glsl-link-precision-debug
- [ ] 宿主实例化 draw 路径？逐帧不可见类 artifact → wind=0 安全范式（坑 #21）
- [ ] 宿主 gate 自建？断言 + perf + 截图三件套（deterministic-build-gates）