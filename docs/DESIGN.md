# DESIGN — Forest Lawn PvZ3D（切片 1 已交付版）

> 仿 Hillpasstrail（AGPL-3.0）的工程纪律，做 3D 植物大战僵尸like。
> 本文档相当于该仓库 SPEC_LOCK 的缩水版：契约、预设表、切片验收标准。
> 原创声明：玩法思路参考 PvZ，但名称、美术、音乐全部原创，不用其商标素材。

## 0. 已交付（slice 1）

- 6 模块 + 2 shell → 单文件 `index.html`（Python 确定性构建，`--check` 逐字节校验）
- WebGL2 渲染：草坪 6×10 格程序化着色、泥土边、方块植物、阴影片、悬停高亮
- 相机：orbit（拖拽/滚轮）+ 4 预设机位（tactical / iso / low / close）
- 拾取：射线打 y=0 平面 → 格子坐标（任意机位下点格子都准，契约 C-3）
- 测试钩子 `window.__PVZ3D`：stats / place / setCam / step / spawnZombie / reset / zombiesState

## 0b. slice 2（已交付）

- 新增模块：`zombies.js`（走 lane / 啃食 / 沉没死亡）、`combat.js`（豌豆发射/飞行/命中扣血）
- 植物带 hp=100、射击冷却 1.4s；僵尸 hp=100、步速 0.6m/s、啃食 12hp/s
- 自动测试 `qa/slice2_test.js`：**5/5 PASS**（走位、开火、扣血、死亡移除、无阻挡僵尸进屋移除）
- 验收截图 `qa_out/slice2_combat.png`

## 0c. slice 3（已交付）

- 新增 `mesh.js`：共享盒体/顶轴四肢/quad 网格（box/limb/quad），植物僵尸豌豆共用
- 植物轮廓：叶板×2 + 茎两段 + 头 + 嘴（朝 +x），开火后座 kick（exp 衰减）
- 僵尸木偶 rig：腿 rotZ 摆（walk 相位 4.2rad/s）、躯干前倾、双臂前持、啃食点头、死亡沉没
- 重构：plants/zombies/combat 全部改用 PV.Mesh；回归 slice2_test 5/5 PASS
- 已知（留给 slice 4）：管线缺 sRGB gamma 编码 → 全画面偏淡、影子显得"浅"；
  近距 zoom 下僵尸腿臂被粗比例躯干遮挡。post 模块补 gamma 与真阴影时一并修
- 验收截图 `qa_out/slice3_iso.png` / `slice3_close.png` / `slice3_iso_noshadow.png`

## 0d. slice 4（已交付）

- 新增模块：`sky.js`（渐变天空盒，unlit）、`forest.js`（46 树+30 灌木环，合并静态 VAO）、`grass.js`（每格 7 丛草叶三角片，单次 draw）
- renderer 新增：距离雾（uFogColor/uFogNF）、unlit 通道（uUnlit）、乘法阴影混合（beginMul：dst*src）
- 阴影改乘法混合后正常变暗（旧 alpha 混合的"发浅"悬案随之解决）
- 已知 workaround：森林地面几何的 vDist 异常（全程满雾，根因未查），
  改用 unlit 直绘 + 天空盒下带同色藏接缝；树/草/草坪雾照旧
- 回归：slice2_test 5/5 PASS
- 验收截图 `qa_out/slice4_iso.png` / `slice4_close.png`

## 0e. slice 5（已交付）

- 相机加 goal 态 + 指数平滑过渡（tick：k=1-exp(-dt*20)）；拖拽/滚轮同时写 cur+goal（取消过渡）
- `focusCell(c,r)` 选中特写：目标点移到格子、dist 4.5、pitch 0.45
- `projectCell(c,r)` 钩子：格子中心→NDC（y=0 地面点，与 pickCell 的 y=0 射线一致）
- 修复两个真 bug：
  1. `PV.Plants.drawQuad` 在 slice 3 重写时被误删，hover 分支一触发就抛异常
     （之前 hover 恒 null 没暴露）——补回
  2. projectCell 原用 y=0.3 投影点，低机位与 y=0 拾取射线错位一格——改 y=0
- 测试 `qa/slice5_test.js` 9/9 PASS：四机位拾取往返、真实鼠标点击种植×2、
  过渡渐进+收敛、特写后拾取仍有效
- 验收截图 `qa_out/slice5_focus.png`

## 0f. slice 6（已交付）

- 新增模块：`audio.js`（WebAudio 合成音效，无资源文件；首次手势 init）、
  `economy.js`（阳光球：天降→落地→点击收集+25；自动每 6s 一颗）、
  `waves.js`（5 波，波内间隔 1.6s，波间 14s；漏怪扣命，3 命清零判负；
  守完 5 波判胜）
- 种植收费 100☀（初始 150☀），钱不够点击播 deny 音；HUD 实时显示
  ☀/波次/命/植物/僵尸数；胜败 overlay + 点击或 R 重开
- 数值冻结：ECON{start150,cost100,sun25,interval6,fall4,life8}、
  WAVES{count5,first20,gap14,base3,per2,interval1.6}、LIVES3
- 测试 `qa/slice6_test.js` 10/10 PASS；回归 slice2 5/5、slice5 9/9
- 验收截图 `qa_out/slice6_play.png`（HUD 为 DOM，验证走 textContent）

## 0g. slice 7（已交付，项目收尾）

- `README.md`：玩法/构建/门槛/模块地图/已知取舍/法律声明
- `scripts/run-gates.bat`：一键门槛 = build --check + slice2 + slice5 + slice6 + perf
- `qa/perf_test.js`：负载门槛（30 植物+8 僵尸+豌豆飞行下 <33ms/帧）；
  实测 1.10 ms/帧
- 全套 gate 实跑 ALL GATES PASS（5+9+10 断言 + 性能）
- 项目状态：slice 1-7 全部交付；后续可做方向 = post 模块（gamma+真阴影+草 sway）、
  更多植物/僵尸兵种、关卡选择

## 0h. slice 8（视觉打磨，已交付）

- FS 改 gamma 正确光照：albedo/雾色 sRGB→linear（pow2.2），线性光照后再编码回
  sRGB（pow1/2.2）；颜色变沉、阴影真正压暗（slice 3/4 记录的"偏淡"根治）
- VS 加草叶摆动：location=3 属性 aSway（草叶顶点基 0 尖 1），uTime 驱动
  sin/cos 位移；其余 VAO 不绑该属性 → 常量 0 不受影响
- 归档清理：HPT 临时脚本×7 + edge-headless/ 移入 `hpt_tests/_scratch/`（移动不删除）
- 全套 gate 复跑 ALL GATES PASS；perf 1.18 ms/帧
- 验收截图 `qa_out/slice4_iso.png`（gamma 后）

## 0i. slice 9（全面去方块化，已交付）

用户反馈"全是方块、和原项目差距大"，本轮彻底换造型+光照+后期：

- **根因修复**：`m4trs(x,y,z)` 三参调用时 scale=undefined → 矩阵 NaN →
  几何整组丢弃。这是 slice 3 起"僵尸躯干/植物茎/叶子消失"的真正原因
  （之前误判为比例/遮挡问题）。trs 现在 scale 默认 1
- 图元库：mesh.js 新增球（lat/lon 低模）、锥台/圆锥（可顶轴）、折叶板；
  getCyl 带缓存；图元附 .pos/.nor 供静态合并
- 造型替换：植物=折叶×2+锥台茎×2+球头+锥嘴；僵尸=锥台躯干+圆柱四肢+
  球手+球头（比例二修：躯干加粗、头收小）；豌豆/阳光=球；
  树=锥台树干+松锥堆或阔叶球簇；灌木=球簇
- 光照：半球环境光（天/地双色 amb）+ 太阳 lambert，线性空间混合
- 后期链：场景渲到 FBO 纹理 → 全屏三角形后处理（饱和 1.18、对比 1.06、
  暗角、抖动抗色带）；resize 时 FBO 重建
- 天空：太阳盘 + 7 团云烘焙进天空盒 VAO；草 7→12 丛/格 + 30% 格点缀小花
- 全套 gate ALL GATES PASS；perf 1.06 ms/帧；构建 55.5 KB
- 验收截图 `qa_out/slice4_iso.png` / `slice4_close.png`

## 0j. slice 10（原版逻辑补全，已交付）

用户要求"按原版逻辑补全：房子等全补、测试好"。新增：

- **房子** house.js：方柱+四棱锥顶+门（低模图元拼）；草坪左缘
- **割草机**：每行一台（park/run/gone 三态）；僵尸过 -5.2 割草线 →
  本行割草机启动横扫清行；割草机用尽后再破线 = 输（替换旧 lives 扣血）
- **植物三兵种**：豌豆（原有）/ 向日葵（50☀，7s 产阳光球）/ 坚果（50☀，
  hp300 肉盾）；种子栏 1/2/3 选种 + 每兵种冷却（3/6/12s，HUD 显示秒数）
- **铲子**：X 切换，点击移除植物
- **僵尸三兵种**：普通 / 锥头（hp175+锥帽）/ 跑步（hp80、speed1.0、前倾+大步）；
  波次混编：wave2 起 45% 锥头、wave3 起 25% 跑步
- **波次横幅**：开波时 HUD "第 N 波来袭!" 3 秒
- HUD 重排：☀ / 🚜 割草机余量 / 波次+横幅 / 种子栏+冷却 / 铲子状态
- 测试：slice6 破线断言改割草机逻辑（含二次破线=输）；新增 slice10_test
  8 断言（ costing/冷却/产阳光/坚果hp/铲子/锥头hp/跑步速度/横幅）
- 全套 gate ALL GATES PASS（5+9+11+8+perf 0.71 ms/帧）；构建 63.1 KB
- 验收截图 `qa_out/slice10_play.png`（房子+割草机+三兵种同框）

## 0k. slice 11（流程补全：菜单/难度/暂停/种子卡片，已交付）

- 开局菜单：标题+三难度按钮（easy3/normal5/hard7 波，PV.LEVELS 配置 first/gap/interval）；
  菜单期间模拟冻结（场景仍渲染当背景）
- 暂停：P 键，冻结全部模拟更新；HUD 显示 paused
- 种子卡片栏（DOM）：豌豆/向日/坚果/铲子四卡；选中金框、冷却/缺阳光变暗+
  黑色遮罩按 cd 比例下降；点击卡片选种、点铲子卡切换
- 种植统一走 plantAt()（扣费+冷却+加植物），钩子 place 同路径
- waves 改读 W.cfg（关卡配置），PV.WAVES 仅留 base/per
- 测试：slice11_test 9 断言（菜单冻结/难度切换/暂停恢复/卡片选种/铲子/冷却变暗）；
  probe_ui_shot.js 整页截图（含 DOM）
- 全套 gate ALL GATES PASS（5+9+11+8+9+perf 0.29 ms/帧）；构建 67.2 KB
- 验收截图 `qa_out/slice11_menu_page.png` / `slice11_cards_page.png`

## 0l. slice 12（HPT 视觉技术移植：程序化纹理 + ACES，已交付）

用户质问"用了 HPT 哪些模块、画面和原来没关系"。审计结论：此前只移植了工程纪律与
概念原型，textures.js（Canvas2D 程序化 PBR）与 frame_post.js（ACES 电影色调）两大
视觉本体没移植。本轮补：

- **texgen.js**：自写实现 HPT 同款技术——Canvas2D 画 albedo（草坪=多色调笔触草+
  低频团块；泥土=团块+碎石；苔藓= speckle+落叶），albedo 亮度→Sobel→切线空间法线
  贴图；SRGB8_ALPHA8/RGBA8 + mipmap + 各向异性 + REPEAT
- renderer FS：世界 xz 投影 UV（uUvScale 按地面族配置），albedo × 纹理笔触
  （sRGB 域乘子，均值≈1 防二次压暗——第一版线性域乘直接黑屏，像素探针定位修复），
  法线扰动 uNrmStr；主 FS 改输出线性
- post PFS：ACES filmic tonemap（线性）→ sRGB 编码 → 饱和/暗角/抖动
- 像素探针 qa/probe_px.js：readPixels 三取样点定位压暗/黑区根因
- 全套 gate ALL GATES PASS（5+9+11+8+9+perf 0.42 ms/帧）；构建 75.1 KB
- 验收截图 `qa_out/slice4_iso.png` / `slice4_close.png`
- 仍未移植（登记）：HPT 的 SSR/kuwahara/真阴影映射/rain/赛车模块（场景无关或成本过高）

## 0m. slice 13（继续移植 + 树重做，已交付）

- **球状光照植被**（HPT trees_foliage 技术）：阔叶树冠/灌木顶点法线改为
  从 blob 中心辐射（pushMeshSph），球簇有体积感；松树保留锥面法线（球状会把
  松塔揉成面团，像素/截图验收后回退）
- **叶隙光斑阴影**（frame_post canopy-shadow 精神轻量版）：texgen 加 dapple 族
  （灰底+深浅团块），乘性阴影 quad 采其 r 通道 mix(0.30,1.15) → 光斑斑驳
- **地表生态密度**（instanced roadside ecosystems）：160 丛草簇/蕨叶铺 moss 环带
- 树重做（用户"把周边的树弄弄"）：46→72 棵、环带 11-24m 三层、阔叶冠四簇、
  约一成枯树（断枝裸干）；moss 提亮一档（0.16,0.22,0.12 → 0.21,0.28,0.16）
- 全套 gate ALL GATES PASS（5+9+11+8+9+perf 0.61 ms/帧，活窗口 87 fps）；
  构建 79.8 KB
- 验收截图 `qa_out/slice4_iso.png` / `slice4_close.png`

## 0n. slice 14（玩法扩展 + 雨天气，已交付）

- **寒冰射手**（175 阳光/6s cd）：冰蓝配色豌豆，命中挂 slowT=3 → 僵尸移速 ×0.5、
  躯体霜蓝 tint（TC 混色，帽子不 tint）
- **樱桃炸弹**（150/20s cd）：落地 1.2s 引信 → Combat.blast(x,z,1.6,900) 半径清行，
  爆炸球闪光缩放+alpha 衰减，炸后植物移除
- **铁桶僵尸**（hp 300 / sp 0.55）：头顶金属桶 cyl；波次 mix 第 4 波起 18% 概率
- **雨天气**（键 W 开关，HPT fx_rain 精神）：post 屏幕空间雨丝（hash 格列滚动）
  + 湿暗 10%；hook rain(b)/Renderer.rainV
- 种子栏 5 卡+铲子移到底部居中（原左上布局扩卡后盖住草坪点击区，slice10
  坚果点击失败暴露此 UX bug，gate 抓回归）
- keys 4/5 选寒冰/樱桃；zombiesState 加 slowT/type 字段
- 全套 gate ALL GATES PASS（5+9+11+8+9+7+perf 0.71 ms/帧）；构建 84.6 KB
- 验收截图 `qa_out/slice14_rain.png`

## 0o. slice 15（对比驱动的画面对齐重绘，已交付）

用户同时运行 HPT（CDP 9222）与 pvz3d（9224），截图+文件构成对比后重绘：

- **周边山体**（用户点名）：45–90m 放 26 座岩石锥+雪顶锥（rockC/snowC），
  靠雾做空气感；sky.js 另加 48 峰山脊剪影环（120m）+ 太阳光晕层
- **树冠色板**（HPT biome vTint 精神）：LEAFP 五色系（绿/深绿/黄绿/橄榄/秋橙），
  每棵抽色；22% 白桦白干
- **远树墙**：240 棵去饱和剪影松（30–70m），仿 HPT farwoods 5600 instanced 的
  合并静态轻量版
- **地表生态**：地被 160→420 丛（7.5–19m 环带）、90 丛路边花点（紫/白/黄）、
  灌木 30→46
- **谷雾空气感**：FS mist 项（低 y × 距离）；第一版 10–34m/0.55 把近景苔藓
  染成灰混凝土，像素/截图验收后改 22–48m/0.45
- 阳光暖调 vec3(0.66,0.60,0.50) 替换中性 0.62（暖阳光冷阴影对比）
- 全套 gate ALL GATES PASS（5+9+11+8+9+7+perf 0.70 ms/帧）；构建 87.8 KB
- 验收截图 `qa_out/slice4_iso.png` / `slice4_close.png` vs `cmp_hpt.png`

## 0p. slice 16（抄 HPT 树冠卡片系统，已交付）

用户指令"能抄的都抄"：树冠从球堆改为 HPT trees_foliage 同构的叶片卡片系统：

- **叶簇 atlas**（texgen.leafAtlas）：512² 四格程序化叶簇（绿/深绿/橄榄/秋橙），
  460 笔/格 + 暗芯笔触；无 mipmap（LINEAR）防格间 bleed
- **pushCard 抄 pushClusterCards**：golden-angle 壳分布、shellDist 0.72+0.34h、
  innerAO=(shellDist-0.52)*1.45+(by*0.5+0.5)*0.35、quadId 四格、rot 随机 roll
- **松塔轮枝抄 buildPineVariant**：8 轮 drooping whorls、每枝 1-2 片羽状叶卡
- **billboard VS**：uCamRight/aOff.x + uCamUp/aOff.y（抄 leafCardsProg 1738 行）；
  aOff/aAO/aUv 属性 loc5/6/4；innerAO 乘 shade
- **距离衰减 alpha cut**：mix(0.42, 0.20, smoothstep(28,150,dist))（抄 1759 行）
- 三个渲染坑（截图验收逐个抓出）：
  1. 4 顶点无索引 VAO → drawArrays 串卡成横跨屏细丝 → 改 6 顶点双三角
  2. 逐顶点 w-cull 误裁地面巨 quad（天空/泥土变白）→ cull 改 uCull  uniform
     仅卡片 pass 开
  3. 相机站在树环里，近卡放大成平行色带 → 卡片 pass near-cull w<6.0
- 18356 卡 / 72 树；perf 0.65-0.86 ms/帧 gate PASS；构建 96.7 KB
- 验收截图 `qa_out/slice4_close.png`（秋橙+绿簇树冠入画）

## 0q. slice 17（抄 frame_post 后期链，代码已交付/取图待窗口重启）

- **bloom**：bright pass（luma>0.55 soft knee）→ 半分辨率 separable blur
  ping-pong（5-tap Gaussian 权重抄 HPT）→ composite 加 0.45
- **kuwahara 油画笔触**：4 象限 3x3 均值+方差、逆方差加权混合，半分辨率，
  composite mix 0.35
- **电影颗粒**：动画 hash 颗粒 ±0.045（sRGB 域）
- **镜头雨滴**：26x15 格慢漂移 bead 高光（雨天叠加）
- 半分辨率 aux FBO（aA/aB/aK）随 ensureFbo 重建；postOff 调试开关可跳辅助 pass
- **alpha cut 距离衰减提前**：mix(0.42,0.12,smoothstep(12,45,dist))——
  远树冠不再被裁成细丝（iso 细丝真因）
- perf gate 0.60 ms/帧 PASS（CPU 侧）；构建 104.5 KB
- 事故登记：22:02 起该页 GPU 通道冻死（toDataURL/captureScreenshot 全超时，
  页面逻辑/状态断言正常），需重启游戏窗口恢复取图

## 0r. slice 18-21（抄单元批量 + 取图链路重建）

- **细丝真因**：pushCard 循环 `k<4` 但卡片 6 顶点 → 非索引 drawArrays 顶点
  错位，每卡一条跨卡斜细丝；改 `k<6` 后 iso 细丝全消
- **rain3d.js**：700 条 3D 雨丝合并 VAO，VS `uFall` 门控 `mod(y-t*9,12)` 循环下落
- **contactAO**：texgen `ao` 径向族 + 渲染模式 uUseTex=3；树/灌木静态 AO quad，
  僵尸脚下动态 AO quad
- **wet ground**（track_ground 精神）：值噪声 puddle mask × uWet，法线提平、
  albedo 压暗、菲涅尔天光 + 太阳高光（uCamPos/uWet uniform）
- **DOF**：深度改 DEPTH_COMPONENT24 纹理，PFS 按 CoC 7-tap 模糊，
  main 按机位预设 setDof（close 0.9 / tactical 0.3 / iso 0.15 / low 0.05）
- **bark**：texgen 桦树皮族 + 模式 4（世界高度竖向纹理采样）；树干独立 VAO
- **草叶**：每格 3 丛 × 6 片拱形宽叶 + 花 Rosette + 10% 秋叶色
- **skydome**：renderer 新增 SKYVS/SKYFS 全屏渐变（暖地平→深蓝天顶+sun glow），
  sky.js 旧 ±150m 天空壳删除，山脊降到 4-12m 雾蓝
- **取图链路**：CDP 大消息回传会杀渲染进程（toDataURL/captureScreenshot 均崩）；
  改页内 pushShot → 本地 cap_server(9226) 落盘；gate bat 自起服务器
- **SSR 完整移植**（frame_post 32 步 march + 4 步二分，零缩水）：场景 FS 把
  puddle mask 写进 alpha 通道（HPT SPEC_LOCK 契约），PFS 按 alpha 门控反射 march
- **wet/time uniform 静默失效真因**：setRain/setTime 在 post program 绑定时设
  scene program 的 location → GL 忽略；setter 内先 useProgram(R.prog) 修复
- **slice 22 批量**：puddle 动画涟漪（rainRipples3Oct 2-oct）、CAS 自适应锐化、
  质量预设门控 kuh/ssr（glsl_common 模式）；VS/FS uniform 精度坑登记
- **slice 23 批量**：花种四型（雏菊星/铃杯/穗/彼岸花，blades_flowers 精神）、
  程序化雨声床（brown noise + lowpass + 天气增益，hud_audio 精神）
- **slice 24 批量**：落叶层（buildLeafScatterGeo 精神）、风床+鸟鸣环境音
  （hud_audio 完整参数）、远峰 ridgedFbm 剪影（sky_backdrop 廉价适配）
- **slice 25 批量**：谷雾漂带升级（glsl_common :593-596）、径向色散边缘
  （frame_post :627-634）、雨滴撞击音（hud_audio :784-812）
- **slice 26 批量**：苔藓 albedo 斑块（track_ground :977-979 顶点色门控）、
  肩坡碎石镶边（trees_foliage buildPebbleGeo 精神）
- **slice 27 批量**：草皮多物种调色（blades_flowers :346）、雷雨片状闪电
  （sky_backdrop :348-355）、溅射粒子（fx_rain 精神，aAO 相位通道）
- **slice 28 批量**：六档调色滤镜（frame_post :648-680，F 键循环）、眼曝光
  天气驱动适配（frame_post :644，readback 版登记为偏差）
- **slice 29 批量**：gravel 纹理族 + 草坪碎石镶边环带（track_ground 肩坡碎石
  精神）；踩坑 #14 VAO 缓冲尺寸（1282 静默不画黑带）已登记
- **slice 30 批量**：暂停散景（frame_post :684-704 12-tap 黄金角）、雾天 mood
  预设（glsl_common :178-193 fog/sky/exposure 三通道）；踩坑 #15 NaN 自引用
  平滑、#16 probe 覆盖顺序已登记
- **slice 31 批量**：makeCurvedTube 样条弯管（trees :13-88）、樱花树 + blossom
  独立花簇 atlas 通道（trees :1230-1248）、金黄落叶松（:1251-1268）、三切面
  苔藓巨岩（:272-319）；踩坑 #17 tint×atlas 相乘、#18 法线未归一已登记
- **slice 32 批量**：竹丛 spray（trees :907-956）、枯立木 snag（:1271-1282）、
  绣球 mophead（:1181-1228，blossom atlas + 蓝 tint）；踩坑 #19 合并 VAO
  stray 黑线（culm/茎推送删除留档，dbgMarks 排查钩子留存）已登记
- **slice 33 批量**：多茎灌木 proto（trees :253-269）、鹅卵石 proto（:321-340）、
  崖板 massif（:342-381 移植/放置删除）、远景林带 quad（:1301-1308 静态 VAO）；
  坑 #19 同族星爆第二例（崖板）已登记；灌木机位安全距离教训入 U44
- **slice 34 批量**：渲染基建双件逐字入库——createMesh/createInstancedMesh/
  upload（glsl_common :640-685，common.js）+ buildSobelNormalWithHeight
  （textures :31-55，texgen 工具暴露）；实例化接线（VS 变体/divisor VAO/
  pebble-grass 转换）排 slice 35
- **slice 35 批量**：实例化接线完成——VS_INST（GPU yaw 重建）+ R.instProg +
  R.drawInstanced + 鹅卵石 56 实例首消费；坑 #20 attr 布局差登记；
  后续消费者候选：grass 草叶、flower 点景
- **slice 36 批量**：HPT tuft VS 三件套（clip cull/thin-out+宽度补偿/easePop/
  风摆/五species palette）移植进 VS_INST uWind 门控分支；tuft 实例化逐帧
  不可见（坑 #21 根因未明）→ 草叶回退合并静态、基建与分支留档；gate 全绿
- **slice 37 批量**：蕨类 rosette（blades :103-156）+ 野花丛（:54-100）逐字
  索引几何经 createInstancedMesh wind=0 路径落地（26+14 实例）；坑 #20 attr
  重指复用；gate 全绿 perf 0.92ms
- **slice 38 批量（用户验收轮）**：房前 prop 审计——花簇/蕨类加房子 diamond +
  门前面 box keep-out；绣球三株南推林缘、樱花西移；绣球白团真因 = 坑 #22
  tint 被 card boost 削白 → 预暗化 [0.25,0.32,0.60] 成蓝紫；同机位 A/B 归属
  确认（坑 #23）；gate 全绿 perf 1.04ms
- **slice 39 批量（用户指令"用桥的画法画房子"）**：HPT 桥段结构 kit（track_ground
  :2517-2666）重绘 house：battered 石基座+coping+木转角柱+桁架 X 撑+桥栏杆栈+
  伸缩缝+lantern bollard；材质降级 flat color（登记偏差）；gate 全绿 perf 1.15ms
- **slice 42 批量（用户选"给 PvZ 游戏加能力"）**：9 档天气接进 GAME 草坪场景
  （拆场景门五处改动，rig 先行消费后挂）；HUD ☁ 徽标；probe_wx_game 双截图
  （clear vs downpour 雨丝+涟漪+压暗）；坑 #37 headless 点击偶发+bisect 规程；
  全 suite 绿 perf 0.68ms
- **slice 40 批量（perf 阶梯）**：rAF 间隔 EMA 自动降档（渲染 scale 1/0.85/0.7/0.55
  + 画质 high→med→low），持续超载 2.5s 触发、10s 恢复；Q 键手动复位；headless
  CDP 门全绿（49 断言 + perf）
- **slice 41 批量（森林小路场景）**：新 weather.js 9 档天气表（HPT glsl_common
  :30-197 逐字 + D1 wetness 补齐）、path.js 样条土路（44.2m，gravel 族 + 路缘
  碎石实例 + 拒绝采样 keep-out 审计）、char.js 笑笑植足步态（stance 脚世界坐标
  钉死 = 无滑移数学保证，探针漂移 <1cm）+ idle 看花；renderer 三层天空
  uZen/uMid/uHor + 天气光 rig（uLightC/uHemiSky/uHemiGround）；场景切换 V /
  机位 C / 天气 T ,. 键；gate 47 断言全绿 + perf 1.00ms；截图 s41_iso/
  s41_follow/s41_weather + 9 档天气图（偏差 D1-D8 登记 PORTING.md U55）
- **valley 批量（独立单文件动画 autumn_valley_truck.html）**：秋季山谷样条山间土路
  + 伐木半挂（原木堆/轮转/车头灯 bloom）+ 轮胎尘土粒子系统 + 贴崖瀑布/河流 +
  金色时段光 rig + ACES/bloom/vignette 后处理；26s 双机位平滑循环；qa/valley_qa.js
  15 断言全绿（0 GL 错误）；与游戏构建隔离（PORTING.md U56 + 坑 26-30 登记）
- **valley v2（同文件迭代）**：九档天气表（setWeatherKey，未知回落 overcast）+
  瀑幕 UV 滚动/河槽菲涅尔强化 + QA 钩子 reset/readPx/fingerprintCore；门扩到
  17 断言全绿（含跨重载确定性、轮无滑移精确、雨密度梯度）；交付截图
  v_iso/v_front/v_water/v_weather（PORTING.md U57 + 坑 31-36 登记）
- 移植方法论与全部单元 recipe 见 `docs/PORTING.md`（可 skill 化）
- gate 全绿（5+9+11+8+9+7+47 + perf 1.00ms）；构建 262.1 KB 确定性 PASS

## 1. 架构契约（不可降级）

- C-1 零外部依赖：无 Three.js、无 CDN、无图片/音频文件；贴图与模型全部代码生成
- C-2 模块纪律：src/ 下 IIFE 挂 `window.PV`，加载顺序固定（见 build.py ORDER）；index.html 永不手改
- C-3 拾取契约：任何机位下 `Cam.pickCell(ndc)` 必须返回合法格子或 null；格子中心世界坐标由 `cellCenter` 唯一决定
- C-4 模拟/渲染分离：rules 模块不碰 GL；renderer 模块不碰游戏规则
- C-5 确定性构建：同一源码两次构建 sha256 必须一致；`build.py --check` 是完成声明的前置条件
- C-6 画质旋钮：dpr/草密度/阴影尺寸全部走 QUALITY 预设表；默认 med（实测档位，勿默认 xultra 级）

## 2. 模块规划（13 个，slice 1 已含前 6 个的雏形）

| # | 模块 | 职责 | 状态 |
| :-- | :--- | :--- | :--- |
| 1 | common | 数学/随机/预设表（网格、画质、机位、颜色） | ✅ slice1 |
| 2 | arena | 草坪网格/泥土/围栏/门廊地形 | ✅ slice1（雏形） |
| 3 | plants | 植物实体：低模+木偶动画+状态机 | ✅ slice1（方块占位） |
| 4 | camera | 机位 rigs/过渡/拾取射线 | ✅ slice1（orbit+预设） |
| 5 | renderer | WebGL2 上下文/ shader/ 绘制编排 | ✅ slice1 |
| 6 | main | 输入/主循环/HUD/钩子 | ✅ slice1 |
| 7 | textures | 程序化贴图（草/土/植物/僵尸 albedo+法线） | 待 |
| 8 | post | 光影后期（软阴影/ACES/可选 bloom） | 待 |
| 9 | sky | 森林天空/丁达尔光/雾 | 待 |
| 10 | forest | 森林环实例化植被 | 待 |
| 11 | grass | 草坪草叶 LOD | 待 |
| 12 | combat | 豌豆/碰撞/阳光/粒子 | 待 |
| 13 | rules+shell | 波次/经济/胜负/僵尸 AI/音频/UI | 待 |

## 3. 预设表（slice 1 已冻结的键）

- GRID: cols=10, rows=6, cell=1.0
- QUALITY: low dpr1.0 / med dpr1.25 / high dpr1.5（默认 med）
- CAM_PRESETS: tactical(yaw0,pitch1.30,dist11) iso(0.62,0.85,12) low(0.18,0.28,9) close(0.95,0.52,5)
- COLORS: soil/grassA/grassB/hover/body/head/shadow（线性 RGB 0~1）

## 4. 后续切片验收标准（每步必须可验证）

- slice 2 战斗：方块僵尸沿 lane 行走；豌豆命中扣血/死亡；Playwright 断言血量序列
- slice 3 造型：植物/僵尸程序化低模+走路/攻击动画；截屏人工验收轮廓可读
- slice 4 森林感：森林环+草+天空+光影；截屏验收
- slice 5 机位演出：四预设平滑过渡+特写；Playwright 点格子任意机位通过
- slice 6 完整局：波次/胜负/重开；Playwright 自动跑完整局
- slice 7 工程收口：单文件+确定性+卫生检查（无外部资源/无商标词）+ qa 门禁

## 5. 复跑命令

```bash
node --check src/*.js
python scripts/build.py && python scripts/build.py --check
# 窗口：双击 start-pvz3d.bat（CDP 端口 9224）
```