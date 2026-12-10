# skills 索引（母体：D:\xx\pvz3d\docs\PORTING.md）

| skill | 一句话 scope |
|---|---|
| hpt-port-workflow | 移植主流程七步 + 零静默简化契约映射 |
| webgl2-instancing-port | 实例化几何移植、attr 布局对表、wind=0 安全范式、坑 #20/#21 排查 |
| glsl-link-precision-debug | 链接期 uniform 精度报错与 rename 绕过、location 错程序 |
| procedural-texgen-sobel | 贴图族 + sobel 法线 + tint×boost 预暗化算式 |
| cdp-qa-harness | CDP 探针模板、pushShot 取图链路、同机位 A/B 归属 |
| scene-placement-audit | keep-out 数学化、拒绝采样循环头、视差归属法 |
| deterministic-build-gates | concat build 确定性 sha、断言+perf 门、不凑绿 |
| porting-doc-to-skill | 手册→skill 六段模板与归组规范（元） |
| hpt-content-catalog | 内容目录：7 地貌模板 / 9 天气表 / 雨滴倒影 源行号+移植状态 |
| pack/（12 文件） | 自包含料体：HPT 12 模块 ↔ 12 pack 全映射（天气/桥/花蕨/texgen/滤镜/树/天空/雨/路模板/砖木/SSR-kuh/音频）逐字源码内联 |

移植新单元时顺序读：workflow → 对应管线 skill → cdp-qa-harness 验收。