# pvz3d 移植手册（PORTING.md）

> 目的：把"从 Hillpasstrail（HPT，AGPL-3.0，`D:\xx\Hillpasstrail-main`）抄视觉单元"
> 这件事的**方法、锚点、坑、验证方式**全部记下来，将来可原样搬到别的项目，
> 也可整理成 skill（见 §6 草稿）。
> 约束：HPT 仓库本身**只读不改**；所有移植代码落在 pvz3d（或宿主项目）src/ 内。

---

## 1. 宿主架构约定（移植前提）

pvz3d 与 HPT 同构的工程纪律（抄自 HPT AGENTS.md 契约）：

- 零外部依赖：纯 WebGL2 + GLSL ES 3.00 + 程序化纹理/网格/音频，禁 CDN/字体/图片资源。
- 单一真源：只改 `src/*.js`，`index.html` 由 `python scripts/build.py` 拼接生成，
  `--check` 做 sha256 字节级确定性校验。**永远手不碰 index.html**。
- IIFE 模块挂 `window.PV`，加载顺序 = `scripts/build.py` 的 ORDER 列表。
- QA 门：`scripts/run-gates.bat`（node --check + build --check + 7 个 gate 脚本 + perf）。
- 渲染器单 FS 多模式：`uUseTex` 0=无纹理 1=世界 xz 地面 2=叶卡图集（alpha cut）
  3=接触 AO 径向 mask 4=树皮；VS 属性槽 loc0..6 = pos/color/normal/sway/uv/off/ao。
- 取图链路：**页内 pushShot → 本地 cap_server(9226)**（原因见坑 #9）。

移植一个 HPT 单元 = 把它的**数学/几何/shader 技巧**适配进这套约定，
而不是复制文件。每个单元 recipe 见 §3。

## 2. 通用移植流程（7 步）

1. **读源**：在 HPT `src/` 里 grep 技术关键词（puddle/SSR/kuwahara/contactAO/…），
   读命中区块（记下行号锚点）。
2. **抽技巧**：写一句话原理（例："SSR = 屏幕空间向上 march 32 步找反射命中 +
   4 步二分细化边缘 + 菲涅尔加权混合"）。
3. **映射宿主**：找到宿主里的等价输入（深度纹理？alpha 通道？相机基向量？），
   列出差异（HPT 用 alpha 0.62-0.715 编码水洼 mask → 宿主用 0.04-0.999 区间）。
4. **写代码**：改宿主 src/，保持 IIFE/构建约定；shader 串按行数组写（便于 diff）。
5. **静态检**：`node --check src/*.js` + `build.py` + `build.py --check`。
6. **动态验**：`probe_boot.js`（boot 无异常）→ `probe_push.js [rain]`（截图落盘）
   → read_image 肉眼比对 `qa_out/cmp_hpt.png` → 跑全 gate。
7. **登记**：DESIGN.md 加小节；本文档加/改 recipe；坑进 §4 清单。

## 3. 单元 recipe

### U1 叶簇卡片树冠（golden-angle shell + 6 顶点 billboard 卡）
- 源：`trees_foliage.js`（canopy 推送区，contactAO 同文件）；卡片 6 顶点契约见
  本项目 `src/forest.js:33 pushCard`。
- 原理：球面 golden-angle 螺旋布点 → 每点一张面向相机的 quad；
  顶点在**相机空间**偏移（`aOff` = ±0.5*cs 旋转后），VS 里
  `wp.xyz += uCamRight*aOff.x + uCamUp*aOff.y` 实现 billboard。
- 移植骨架：pos 重复 6 次同中心；off 两两成对角；uv 取图集 2×2 单元之一。
- 坑：循环顶点数必须 = corners 数组长度（6）。**写成 4 会跨卡错位出细丝**（本项目真踩过）。
- 验证：iso 截图无斜细丝；canopy(false) 对照。

### U2 球面光照 foliage 法线
- 源：`trees_foliage.js` pushMeshSph（`src/forest.js:53` 同构）。
- 原理：法线 = (顶点 - 球心) 归一化，模拟 foliage 内部透光的"each leaf lit by its own normal"。
- 移植：普通 mesh 模板变换到世界后按 blob 中心算径向法线。

### U3 alpha-cut 叶卡 + 距离淡出
- 源：HPT foliage alpha-test 惯例（`trees_foliage.js` 注释区）。
- 原理：FS `if (tex.a < cut) discard;` cut 随距离**收紧**防远处碎成 sliver：
  `mix(0.42, 0.12, smoothstep(12.0, 45.0, vDist))`。
- 坑：cut 不随距离收紧 → iso 下 canopy 变拉丝（本项目踩过，与 U1 坑叠加）。

### U4 后期链（bright→blurH/V→kuwahara→composite）
- 源：`frame_post.js`（kuwahara `evalSoftKuwahara` :326，混合 :404-407，
  颗粒/雨滴 :551-603）。
- 移植：半分辨率 aux FBO 三级（bright→blur→kuh）+ PFS composite：
  DOF → kuh mix 0.35 → bloom add 0.45 → SSR → ACES → grain → lens droplets。
- 坑：kuwahara 半径按 linZ 分档（28-110m rad=2，110-150m rad=1）。

### U5 电影 DOF
- 源：`frame_post.js` cinematic DOF 区。
- 移植：深度纹理（DEPTH_COMPONENT24）重建 vz；
  `coc = clamp(abs(vz-uFocus)/(uFocus*0.9),0,1)*uDof`；7-tap 半径 `coc*6/uRes`。
- 每机位预设强度：iso 0.15 / tactical 0.3 / low 0.05 / close 0.9。

### U6 SSR 水洼反射（32 步 march + 4 步二分）——完整移植，不缩水
- 源：`frame_post.js:410-467`；alpha 契约：`track_ground.js:854-857`
  （"Encode puddle wetness into alpha … 0.62..0.71 -> reflective puddle for SSR"）。
- 原理链：场景 FS 把 puddle mask 写进 **alpha 通道**（HPT SPEC_LOCK 契约）→
  后处理按 alpha 门控 → 屏幕空间向 +y march（步长 0.0086 递增 9.5%/步，
  横向 `(0.5-uv.x)*0.06` 透视收敛）→ 命中条件 = 非水洼 && (深度比 ≥0.52 或天空)
  且 uv.y 高于当前 → 4 步二分细化 → 3-tap 横向 glossy + bloom pickup →
  菲涅尔 `mix(0.38,0.78,smoothstep(3.5,36,linZ)) * mask * distFade * hit` 混合。
- 宿主适配：水洼 mask = 值噪声 smoothstep(0.52,0.72,nz)*uWet；
  alpha 区间用 (0.04, 0.999)；雨滴涟漪 ripOff 保留（fx_rain 精神）。
- 坑：AO quad 的 alpha blend 会轻微污染 mask（树底反射略弱，可接受）；
  天空 alpha=1 必须算命中（`ma>=0.999`），否则反射 march 穿不过天空。

### U7 湿地面（puddle mask + 菲涅尔天光 + 太阳高光）
- 源：`track_ground.js:410-447, 585-607, 824-847` 的 wet/puddle 模型精神
  （SSR 的廉价替身；完整 SSR 见 U6）。
- 移植：场景 FS `uWet` 门控：法线提平 `mix(n, up, puddle*0.8)`、
  albedo ×0.55、菲涅尔天光 `pow(1-dot(V,n),3)`、太阳 spec pow 90。
- 坑：**uniform 设置时机**——setRain/setTime 在 post program 仍绑定时调用会
  静默失效（见坑 #1），必须先 `useProgram(R.prog)`。

### U8 接触 AO 径向 decal
- 源：`trees_foliage.js:1343 createInstancedMesh(aoQuad,3600)`、:2046 等 push 点、
  :2780-2787 绘制。
- 移植：径向渐变贴图（`texgen.js aoRadial`）+ uUseTex=3 模式
  （`oa *= texture(uAlb, vUvA).a`），树/灌木静态 quad、僵尸动态 quad，y=0.02。

### U9 树皮纹理
- 源：`textures.js` 程序化树皮惯例。
- 移植：Canvas 程序化（底色 #b8b4ac + 90 竖纹 + 26 暗裂 + 60 斑点），
  采样用世界坐标 `vec2((x+z)*3.0, y*2.0)` 免 UV 展开。

### U10 拱形草叶丛 + 花 Rosette
- 源：`blades_flowers.js:13-22`（"6 lush wider arched blades"）。
- 移植：每叶 = 基 quad + 中段 quad 弯向尖（9 顶点），sway 权重 0→0.45 渐变；
  每格 3 丛 × 6 叶；花 = 5 瓣 rosette；10% 概率秋叶色。

### U11 3D 雨丝
- 源：`fx_rain.js`（splash/mist/ripple 池 :36-55, :297-454）的"雨=相机空间条带"精神。
- 移植：700 条 streak 合并 VAO；pos=中心、off=±w/±len 相机空间角；
  VS `uFall` 门控 `wp.y = mod(wp.y - uTime*9.0, 12.0)` 循环下落；
  blend alpha 0.40，画完恢复状态。

### U12 天空 dome 渐变
- 源：`sky_backdrop.js:274-316`（uSkyZenith/Mid/Horizon 三段 mix + sun glow）。
- 移植：全屏三角形 SKYVS/SKYFS；射线方向**不用矩阵逆**：
  `normalize(uCamRight*x*uTan*uAspect + uCamUp*y*uTan + uFwd)`
  （R.frame 每帧存 view 行 0/1 与 fwd/tanV）。
- 坑：drawSky 结束必须 `gl.useProgram(R.prog)`，否则后续场景画在 skyProg 下
  （loc0 vec2 vs vec3 错配 → 几何退化全黑/全空）。
- 坑：俯角大的机位整屏落在 GND 色带是**正确行为**，不是 bug（拿水平机位验收渐变）。

### U13 双色云 + 雾蓝山脊剪影
- 源：`sky_backdrop.js` 云 lobes（lit-top/shaded-base 双色）；山脊环。
- 移植：云 = 3 档色 lobes [0.82,0.86,0.88]/[0.62,0.68,0.72]/[0.48,0.54,0.58]；
  山脊 = 48 峰三角环 radius 120、高 4-12m、雾蓝 [0.30,0.38,0.46]。
- 坑：山脊太高（10-28m）会盖住整片 dome 渐变 → 降到 4-12m。

### U14 镜头雨滴/污点
- 源：`frame_post.js:551-603`（refractive droplets + smudges，雨/积水门控）。
- 移植：PFS 尾部程序化 droplet（hash 网格 + 折射采样 scene + 边缘高光），
  uRain 门控。

### U16 puddle 动画涟漪（rainRipples3Oct）
- 源：`track_ground.js:192-245`（oct0 = 5×5 宏环 radius1.48/宽0.048，
  h<0.36 跳过格；oct1 = 3×3 毛细环；返回 vec3(法线扰动.xy, sparkle.z)）。
- 移植：scene FS 加 `h21()` + `rainRipples(wp, t, vDist)` 助手；wet 块内
  `n = normalize(n + rip.xy*puddle)`、`col += skyTint * rip.z * puddle * 0.45`。
- 坑：FS 默认 precision=mediump，VS=highp；跨阶段同名 uniform 必须**两边都显式
  highp**，否则 LINK 报 precision differ（本项目踩过）。
- 验证：雨天截图水洼上出现同心扩散环。

### U17 CAS 对比度自适应锐化
- 源：`frame_post.js:314-324`（4-tap min/max → amp → 反锐化混合）。
- 移植：PFS 在 vz 重建后、DOF 前调用 `evalCAS(vUv, c, smoothstep(55,14,vz)*0.6)`
  （近景锐、远景免）。
- 要点：amp 用 `min(mn, 2-mx)/mx` 限制过冲；输出 clamp 0..8。

### U18 质量预设门控后期链
- 源：`glsl_common.js:274-277`（low/med 关 kuwahara+ssr，high/xultra 开）。
- 移植：`PV.QUALITY` 加 kuh/ssr 标志；`R.resize` 写 `R.kuhMix`（0.35/0）与
  `R.ssrOn`；PFS 的 kuh 混合改 uniform `uKuhMix`；setRain 的 ssr = v*ssrOn。
- 坑：resize 里重发 setRain 以刷新 ssr uniform（uniform 是 per-program 状态）。

### U19 花种四型（species diversity）
- 源：`blades_flowers.js:3`（4-Bloom Wildflower Clusters 黄/白/绯/蓝紫）、
  :53-89（basal foliage + tilted multi-petal blooms）、:184-207（彼岸花 spider lily）。
- 移植：`grass.js flowerSpecies(sp)` 四型共用 blade() 原语：
  sp0 雏菊=8 平瓣星+黄心 disc；sp1 铃杯=3 瓣向内拱（crimson 郁金香）；
  sp2 穗 lupine=3 层递减环+尖瓣（blue-purple）；sp3 彼岸花=6 放射弯瓣+4 细蕊。
- 要点：每格随机 sp + 随机朝向；rosette 叶环保留做基叶。

### U20 程序化雨声床（brown noise ambience）
- 源：`hud_audio.js:504, :1106`（程序化合成、gain 随 rainLevel/puddle 强度，零音频资源）。
- 移植：`audio.js A.rainBed(on)`：2s brown-noise buffer loop → lowpass 1100Hz →
  gain；`setTargetAtTime` 0.4s 淡入淡出绑天气；drawFrame 跟踪 rain 变化触发；
  pointerdown 手势 init ctx 后补一次同步。
- 坑：AudioContext 必须用户手势后建；bed 节点懒创建只建一次。

### U21 落叶层（fallen leaf litter）
- 源：`blades_flowers.js:159-182 buildLeafScatterGeo`：每簇 4-6 片 4 顶点
  diamond quad（y 0.03-0.04 微抬防 z-fight），autumn 棕系调色板。
- 移植：`grass.js leafQuad()` + 46 簇散布泥地环（半径 6.5-19.5，草坪内排除），
  簇内随机偏移/旋转/尺寸 0.09-0.13，1/5 概率橙叶。
- 验证：low 机位泥地上可见橙色 diamond 叶簇。

### U22 风床 + 鸟鸣环境音
- 源：`hud_audio.js:521-525, :1129-1130`（白噪声 → bandpass 360Hz Q0.85，
  freq=240+lvl*420、gain=lvl*0.072，setTargetAtTime 0.22s）；
  :739-765（鸟鸣：2-3 正弦 note、2.3-3.7kHz、上-下双 ramp、随机 stereo pan、
  peak=0.017*level）；:1152-1155（计时器 2.4-6.2s，雨天抑制）。
- 移植：`audio.js A.wind(lvl)` / `A.bird(level)` 同参数；main 手势后 wind(0.35)
  常开；drawFrame birdT 计时，非雨时触发。
- 坑：StereoPanner 可能缺失 → 回落 destination；onended 里断链防泄漏。

### U23 远峰 ridgedFbm 剪影（廉价适配 raymarch peaks）
- 源：`sky_backdrop.js:138-159`（ridgedFbm 三层大气 vista；HPT 用 raymarch，
  此处适配为 dome shader 内 azimuth 脊线，零几何成本）。
- 移植：SKYFS 加 h21s/nz2/ridgedFbm；az=atan(dir.x,dir.z)；两层脊线
  ph1=0.015+r1*0.085（近、深）、ph2=0.008+r2*0.05（远、浅雾蓝）；
  vDir.y 低于脊线 → mix 峰色；插在渐变后、sun glow 前（glow 叠在峰上=大气感）。
- 验证：low 机位松墙后出现灰蓝峰群剪影。

### U24 谷雾漂带（valley mist ribbon，升级旧简版）
- 源：`glsl_common.js:593-596`：mistDrift 漂移 × valleyBand=exp(-max(y+3,0)*0.052)
  × 距离积分 (1-exp(-dPast*k))*0.62。
- 移植：scene FS 替换旧简版 mist：drift 用双 sin 慢漂移（免噪声表），
  vband 高度指数衰减，fValley 距离积分（k=0.03 适配 50m 场景），
  mix 冷雾色 clamp 0.7。
- 验证：low 机位泥地环/树根裹冷雾带，峰墙半隐。

### U25 径向色散边缘（radial chromatic dispersion）
- 源：`frame_post.js:627-634`（caAmt=smoothstep(0.38,0.94,rad)*amt；
  r/b 通道沿径向 ±caDir 取样 mix 0.34）。
- 移植：PFS SSR 后、ACES 前；boost surge 分量 N/A 用常数 0.0012。
- 要点：只偏 r/b，g 通道不动（避免整体色偏）。

### U26 雨滴撞击音（glass ping + body thump）
- 源：`hud_audio.js:784-812`：sine 1.3-2.7kHz→×0.62（24ms）+ triangle
  320-560Hz→×0.45（34ms），随机 stereo pan，gain 0.022/0.020×intensity。
- 移植：`audio.js A.drop(intensity)`；main dropT 计时 0.12-0.40s，仅雨天触发。

### U27 苔藓 albedo 斑块（moss cushions）
- 源：`track_ground.js:977-979`：moss=smoothstep(0.45,0.78,noise(xz*0.8)) ×
  (1-高度衰减)，alb mix 向 [0.055,0.135,0.048] *0.62。
- 移植：scene FS 用顶点色棕门控（step(vC.g, vC.r*0.9)）+ y<0.05 地面门控，
  mnz 双 sin 伪 fbm；免 texture-mode 假设（泥地/ lawn 自动区分）。
- 验证：low 机位泥地环出现暗绿苔斑，草坪不受污染。

### U28 肩坡碎石镶边（pebble verge edging）
- 源：`trees_foliage.js:1311 buildPebbleGeo` + :2117-2129（碎石紧贴泥缘、
  半埋 y-0.04、随机旋转/缩放、三色 stone/dark/moss）。
- 移植：forest.js 压扁球（sy=0.55s, sz=0.85s）：64 颗绕草坪周界矩形
  ±0.5 抖动 + 46 颗泥地散布（含 40% 双生簇）；独立 pvao 三属性 pass。
- 验证：截图草坪边缘与泥地散布灰黑碎石点。

### U29 草皮多物种调色（turf multi-species palette）
- 源：`blades_flowers.js:346`（deep pine-moss / emerald clover / olive wild-grass
  / warm sedge 四物种草色）。
- 移植：grass.js 每 tuft 6 叶独立抽 TPAL 四色 × shade 抖动；autumn 概率覆盖保留。
- 验证：截图草坪出现橄榄/暖莎色 tuft 混植。

### U30 雷雨片状闪电（sheet lightning）
- 源：`sky_backdrop.js:348-355`：boltCell=floor(t*0.42) 每格随机 boltAz；
  boltDist 到 (az, y-0.24)；flashPulse=pow(|sin(1.85t)*sin(4.3t+0.9)|,8)；
  sheetGlow=exp(-d²*4.2)*(0.28+1.45*pulse)*uStorm。
- 移植：SKYFS 加 uStorm/uTimeS（drawSky 每帧发，R.rainV/R.skyT 供值）；
  峰剪影后、sun glow 前叠加；另加全域 flashPulse*0.12 天光抬升。
- 验证：雨天 dome 局部蓝白辉光随 pulse 闪。

### U31 溅射粒子（raindrop ground impact bursts）
- 源：`fx_rain` 溅射精神（雨滴落地爆开小水花）。
- 移植：rain3d 第二 VAO：140 个地面小 quad，aAO 通道携带随机相位；
  VS 加 uSplash 分支：ph=fract(uTime*0.9+aAO*6.28)，k=1-ph，
  wp.y+=0.10k²，off 乘 k（弹起+收缩）；draw 时 splash=1、alpha 0.5。
- 坑：aAO 复用为相位通道，非 splash pass 时该通道=1 无副作用。

### U32 六档调色滤镜（color grade presets）
- 源：`frame_post.js:648-680`：uFilterId 六分支 VERDANT/GOLDEN/CYBER/FILM/NOIR/
  CINEMA（smoothstep 曲线对比 + 高光/阴影双 tint mix + 饱和度 lift；NOIR 带
  warmAccent 选择性保色）。
- 移植：PFS ACES 后整块照搬（col→c）；`PV.FILTER` 全局 + 键盘 F 循环六档 +
  `__PVZ3D.filter(f)` 钩子；pvz3d 自带 vignette 保留（HPT vig 行不重复）。
- 验证：默认 CINEMA 档截图对比度/暖调明显强于旧 native 饱和度版。

### U33 眼曝光适配（eye exposure）
- 源：`frame_post.js:644, :907, :986`：effExp=uExposure*max(0.42,uEyeExposure)。
- 移植：PFS effExp 公式照搬；驱动 = 天气（雨天 target 1.25 提曝光，模拟 HPT
  暗雨自适应）+ `R.userExp` 预留；setTime 内 3%/帧平滑。
- **登记偏差**：HPT 的 readback 自动曝光未移植（CPU 1×1 回读有渲染器死亡风险，
  见 §4 取图链路坑）；天气驱动是等价精神实现，别项目接真 readback 时只换驱动源。

### U34 碎石镶边环带（gravel verge band + texgen 族）
- 源：`track_ground.js:2117-2129` 肩坡碎石 + `textures.js:466` 矿物 grit 精神。
- 移植：texgen 新族 `gravel`（灰-棕卵石 ellipses + 暗缝 + 亮 grit，sobel 法线
  1.2）；arena 草坪外 1.1m 环带 8 tri VAO（y -0.01）；main soil 之后、lawn 之前
  以 `useTex('gravel',2.4,1.2)` + 暗色乘子绘制。
- 坑（血泪，已登记 #14）：VAO 的 col 缓冲只给了 count 个 float，需 count*3；
  缓冲不足 → VAO 状态无效 → bindVertexArray/draw 粘 1282 且静默不画，
  露出下层森林地板形成"黑环带"假象。
- 验证：截图草坪四周均匀碎石环带。

### U35 暂停散景（cinematic pause bokeh）
- 源：`frame_post.js:684-704`：12-tap 黄金角散景（每 tap 独立 ACES）、中心权重
  （rad 衰减 0.34）、丝绒蓝暗化（desat 0.24 + ×[0.70,0.74,0.82] 0.52）。
- 移植：PFS 滤镜块后整块照搬（tap 的 ACES 内联展开，无函数）；`uPauseBlur`
  由 `pbTarget`（暂停/钩子）经 setTime 10%/帧平滑；`NaN||0` 坑见 #15。
- 验证：dbg_pause.png 全幅柔焦+冷暗化，恢复即清零成本。

### U36 雾天 mood 预设（weather palette switch）
- 源：`glsl_common.js:178-193` MIST 预设：fogColor [0.58,0.64,0.68]、
  天空冷灰蓝 tint、exposure 0.90。
- 移植：`R.setMood(0|1)`：moodSky tint 乘进 SKYFS 输出（uMoodT）、moodFog
  覆盖 uFogColor、moodExp 乘进眼曝光 target；`PV.MOOD` + 键盘 M + 钩子。
- 偏差登记：HPT 还有 hemi/tyndall/cloud 字段，本项目无对应 uniform，
  只取 fog/sky/exposure 三通道（截图冷调可见）。

### U37 makeCurvedTube（样条弯管树干/枝）
- 源：`trees_foliage.js:13-88`：Catmull-Rom/二次样条 + 平行传输圆截面 +
  根部 flare；逐字移植为 forest.js `tubeGeo`（去掉 uv/col 通道）。
- 配套 `expandTpl`：indexed geo → 非索引模板 {count,pos,nor} 供 pushMesh 合并。

### U38 樱花树 + blossom 花簇 atlas（独立卡片通道）
- 源：`trees_foliage.js:1230-1248`：5 段弯管干 + 5 金角壳簇 112 卡、
  coreCol=null（零暗核）；`pushClusterCards :112-139` 逐字适配 pvz3d pushCard。
- 关键偏差修复：粉 tint × 绿叶 atlas = 浑浊橙（坑 #17）→ 新增 texgen
  `blossom` 族（2×2 白粉 petal rosette + 黄芯，透明底）+ 独立 sakVao/绘制
  通道（useTexCards('blossom')）。截图左上粉樱验收。

### U39 金黄落叶松
- 源：`trees_foliage.js:1251-1268`：同管线，gold tint [0.82,0.66,0.22] ×
  叶 atlas = 合格金黄，无需独立通道；5 簇 68 卡。截图右上验收。

### U40 三切面苔藓巨岩
- 源：`trees_foliage.js:272-319`：参数球 + 平面切 + strata/crag；逐字移植
  `rockGeo`；苔冠按法线 y 门混色（expandTpl 法线未归一，先归一再门，坑 #18）。
- 偏差：切面深度 +0.35 变浅（草坪尺度下原深度读作皱纸）；基色压到 0.32。

### U41 竹丛（spray 保留 / culm 删除）
- 源：`trees_foliage.js:907-956`：4 culm 弯管 + 上 55% 每 culm 7×2 片
  羽状叶 spray（金角分布、壳距 0.55-1.0）。
- 适配：spray 进叶 atlas 通道（竹绿叶色天然匹配）；**culm 推送删除**（坑 #19）。

### U42 枯立木 snag
- 源：`trees_foliage.js:1271-1282`：7 段银灰/暗灰弯管裸枝，零叶片。
- 逐字 tubeGeo 合并 bark VAO；两实例置林缘（无尖刺副作用，与竹 culm 对照）。

### U43 绣球（blossom atlas + 蓝 tint =  mophead）
- 源：`trees_foliage.js:1181-1228`：5 弯管茎 + 8 叶 collar + 7 花球×2 卡。
- 适配：collar 进叶 atlas（绿）；花球进 **blossom 通道 + 蓝 tint [0.5,0.62,1.0]**
  ——复用 U38 的花瓣 atlas 做绣球 mophead，零新纹理；茎推送删除（坑 #19）。

### U44 多茎灌木 prototype
- 源：`trees_foliage.js:253-269`：4 弯管茎 + 4 金角壳簇（30/22/20/16 卡，
  csBase 0.86，seed 73.1），零实核；逐字适配 clusterCards + 叶 atlas 绿 tint。
- 8 实例置林缘；**机位安全距离**：首版放在 (-7.5,-6.5) 贴 tactical 机位脸，
  视图全被叶片堵死 → 挪 (-8.8,-8.2)。prop 摆放前查 CAM_PRESETS  orbit 半径。

### U45 鹅卵石 proto
- 源：`trees_foliage.js:321-340`：8×6 椭球（0.22/0.10/0.17）法线=归一 pos，
  col 0.32 灰绿；逐字移植；56 实例撒 verge（24）+ 林床（32）。

### U46 崖板 massif（移植但放置删除）
- 源：`trees_foliage.js:342-381`：20×14 层理岩体（三频 strata + baseWiden +
  y 钳制）；函数逐字留档，**两实例放置删除**：渲染为从场景中心放射的巨型
  淡色 quad 星爆（坑 #19 同族未明 artifact）；天空山已承担地平线景深。

### U47 远景林带 billboard quad
- 源：`trees_foliage.js:1301-1308` fwQuad（竖 quad + (0,0.3,1) 法线）+ 远推放置。
- 适配：44 实例静态 VAO（pos/col/nor 三 attr），半径 55-85、高 8-18、面朝草坪、
  深绿 tint；雾把远端染成雾色 = 雾中远林剪影（tac 机位验收）。

### U48 mesh/instanced-mesh 基建库（逐字，未接线）
- 源：`glsl_common.js:640-685`：`PV.createMesh`（VAO + 0-3 attr + 可选 IBO
  16/32 位自适应）+ `PV.createInstancedMesh`（loc4/5 两 vec4 divisor=1 实例
  缓冲 + dataA/dataB CPU 暂存 + `upload(count)` bufferSubData 增量上传）。
- 逐字移植进 common.js；**接线留 slice 35**：需要实例化 VS 变体（HPT 的
  aInstA=xyz+scale、aInstB=yaw/width/species/tint，GPU 侧重建 yaw 旋转）+
  divisor VAO 通道；库本体已可被任何未来项目直接复用。

### U49 buildSobelNormalWithHeight（逐字，工具暴露）
- 源：`textures.js:31-55`：高度 canvas → 切线空间法线贴图（wrap-aware sobel、
  strength 可调、alpha 透传）。
- 逐字移植进 texgen，暴露 `PV.TexGen.sobelNormal(heightCanvas, strength)`；
  FS 法线贴图通道未接线（pvz3d 光照用逐顶点法线），登记为待接偏差。

### U50 实例化接线（VS_INST + instProg + drawInstanced + 鹅卵石首消费）
- 源：HPT `blades_flowers.js:289-330` / `trees_foliage.js:1393-1430` 的
  aInstA/aInstB GPU-yaw 重建模式（cy/sy 旋转 + widthScale + tint）。
- 适配：renderer 新增 `VS_INST`（loc0 pos/loc1 color/loc2 normal + loc4/5
  实例 vec4，共享主 FS）→ `R.instProg` + `R.iu` uniform 集；`R.drawInstanced
  (mesh, n)` 助手（切程序/送 proj+view+雾/useTex=0/画/drawElementsInstanced/
  切回主程序）；`R.frame` 存 `R.curProj/curView` 供助手取用。
- 首消费：鹅卵石 56 实例静态转换（dataA=xyz+scale，dataB=yaw/1/0/tint，
  upload 一次）；verge 灰点验收。
- **坑 #20 attr 布局差**：HPT createMesh 绑 loc1=normal/loc2=uv/loc3=color，
  pvz3d 场景 VS 是 loc1=color/loc2=normal/loc3=sway——createInstancedMesh 后
  必须在同一 VAO 重指 `bindAttr(1,3,colors)` + `bindAttr(2,3,normals)`，
  否则法线/颜色错位（不报错、只画错）。

### U51 草 tuft 实例化尝试（VS 分支移植 / 放置回退）
- 源：`blades_flowers.js:269-332` tuft 池 + VS 三件套：clip cull（:303-307）、
  远距 stochastic thin-out + 宽度补偿（:308-320）、easePop 弹出（:321-328）、
  风摆 sin(uTime*2.4+x*0.24+z*0.21)*0.11*t²（:323-324）、五species turf palette
  （:346，VS 侧 pal() 查表）。
- 移植成果：VS_INST 的 `uWind` 门控分支逐字带这些技巧（pebble 消费走 wind=0
  不受影响）；模板 blade（9 顶点 h=1 归一 + 风权重逐顶点）+ 实例池填充代码留档。
- **回退原因（坑 #21）**：逐帧 G.draw 内调用不可见（gl 无新错误、数据正确、
  手动帧间同参调用可见）；合并静态草叶恢复，场景无回归。

### U52 蕨类 rosette（索引几何 → instanced，wind=0）
- 源：`blades_flowers.js:103-156`：11 羽状复叶拱形蕨（每叶 6 对锯齿侧小羽片
  + 尖端叶，逐叶色阶 cStem→cTip）；逐字移植为索引 geo。
- 适配：createInstancedMesh（索引 IBO 路径 drawElementsInstanced）+ pit #20
  attr 重指；26 实例林床散布（草坪矩形回避）；**wind=0 路径**（坑 #21 绕开，
  pebble 已验证逐帧稳定）。

### U53 野花丛 cluster（索引几何 → instanced，wind=0）
- 源：`blades_flowers.js:54-100`：9 叶基 + 9 朵 addNaturalBloom 扇形花冠
  （紫/品红/白/黄五色系，tilt 倾斜花头）；逐字移植。
- 适配：同 U52 实例化；14 实例 verge 环点缀；close 机位验收紫点可见。

### U54 桥的画法画房子（bridge kit → house 重绘）
- 源：`track_ground.js:2517-2666` 桥段结构 kit + 材质palette（:2518-2524
  stoneAbut/stoneCap/brickAbut/timberCurb/steelMain/steelFlange/steelGusset/
  amberLamp 逐字）。
- 移植到 pvz3d house.js（用户指令"用桥的画法画房子"）：
  battered 石砌基座 frustum（下宽上窄，:2539-2540 taper 精神）+ coping 压顶环
  （:2547-2549）+ 四角木转角柱 + 南北面桁架 X 撑 + portal strut（:2618-2643
  lacing 精神）+ 门廊 deck + 桥式三层栏杆栈（timber 0.22 / gusset 1.02 /
  flange 0.58，:2658-2660）+ deck 伸缩缝条（:2589-2591）+ 门旁 lantern bollard
  四段栈（stone8/hex-iron/amber-hex/cap，:2550-2554，amber [3.2,2.05,0.65] clip
  成自发光感）。
- **登记偏差**：HPT 桥用 addQuad/addBeam 材质族贴图（granite ashlar :948 /
  timber :1014 / brick inlay）；pvz3d house 仍为 flat color（无 ashlar/brick
  texgen 族）——结构逐字、材质降级为色板，别项目接真贴图时换 useTex 即可。
- 朝向坑：pvz3d getQuad = 水平 XZ 面（mesh.js:47）；竖板要 rotZ90（door 先例），
  横板直接 trs；rotY(yaw) 把 local +x 映到 (cos yaw,0,-sin yaw)——X 撑要面内
  对角须 yaw=atan2(-uz,ux)，panel 要法线朝外须 yaw=atan2(ux,uz)。

### U55 森林小路场景（样条土路 + 植足步态 + 天气表接线）
- 源：`skills/pack/01-weather-presets.md`（HPT glsl_common.js :30-197
  WEATHER_PRESETS 逐字 9 档 × 16 字段）+ :254-256 apply 回退规则 + pack/03
  tuft 几何（U52/U53 已入库）+ HPT track_ground 样条/keep-out 精神。
- 新模块：weather.js（表 + apply/next/setAuto/tick/state）、path.js（路/植被/
  碎石/远墙/AO + audit）、char.js（笑笑分段绑定 + 步态）。build.py ORDER 在
  main.js 前 += weather/path/char。
- 路：Catmull-Rom 控制点（kit.tubeGeo :86-93 同款公式）+ 弧长 LUT（600 采样，
  恒速行走）+ 150 段 ribbon（y=0.012，褐色顶点色触发 FS moss gate
  `vC.g<=vC.r*0.9`）+ gravel 族贴图（useTex 'gravel' 2.2/1.1）。
- 植被带：路侧树复用 forest.js 导出 kit（F._kit：pushMesh/pushCard/clusterCards/
  tubeGeo/expandTpl/hsh/GA）松/阔叶/birch；灌木 tubeGeo 茎 + clusterCards；蕨/
  花簇用 grass.js 导出 G._geo 逐字几何实例化 wind=0（坑 #20/#21 无事故路径）；
  路缘碎石实例（椭球 proto 与 forest pebbleGeo :493-510 同尺寸）；130 锥远墙
  40-72m 撑地平线。
- keep-out：拒绝采样循环头（tries 上限 + 池 guard + 成功 i++）+ distToRoad
  数学判定（220 点折线）；tree >halfW+1.7 / shrub >halfW+1.0 / fern·flw
  >halfW+0.30；audit() 导出违规/最小距离/计数供门断言（violations==0）。
- 笑笑：分段绑定（头/躯干/双臂/双腿独立模型矩阵，几何 = mesh.js box/limb
  模板）；步态 = 植足（foot-planting）：stance 相脚底世界坐标钉死在锚点
  （路面采样点 + 角色右向量侧偏，与髋同侧——用路面法线会把脚放到反侧，
  gap=2×0.075，本 slice 修复），swing 相 smoothstep 插值锚点 + 0.10 抬脚；
  body bob = |sin(2π·phase)|；臂摆与同侧腿反相；idle 7-13s 随机停步看花
  （headYaw→最近花 ≤3.5m，headPitch+0.30）；路端掉头。
  探针：stance 脚漂移 <1cm / 肢体底 == 脚锚 <3cm / 位移 ∥ 切线 dot>0.9。
- 天气接线：renderer FS 加 uLightC/uHemiSky/uHemiGround（默认值 = slice 41 前
  硬编码值，game 模式零变化），SKYFS 改三层 uHor→uMid→uZen 渐变；
  R.setWeather(preset,key) 驱光向/光色/hemi + 天空三层 + fog 色 + storm
  (downpour) + exposure + wetness→setWet（path 场景 wet 链）+ rainOpacity→
  post 雨丝；R.clearWeather() 场景回切恢复 game look。
- 场景切换：main.js PV.SCENE 'game'|'path'；V 键 / hook scene()；`#path` hash
  启动直达小路场景（观看不进游戏）；path 帧不画任何 game 元素（lawn/soil/
  house/plants/zombies/Econ 全跳）；回 game 恢复 boot 初始态（menu 开 + 模拟
  冻结 + seedbar 显）；相机 follow（默认，yaw=atan2(-朝向) 身后置）/ iso /
  tactical（C 键循环）。
- **登记偏差**：
  - D1 wetness：源表 5 档缺 wetness（overcast/storm_break/downpour/dusk/dawn）
    → 加载期 filledWetness 按 clamp(rainDensity*0.5, 0.15, 0.9) 补齐并导出，
    门断言补齐确定性。
  - D2 tyndallStrength/tyndallColor：宿主无 godray 消费端 → 忽略不参与曝光
    （pack/01 规则）；pack/02 的 tyndall 光柱实现留待别项目。
  - D3 cloudBright/cloudDark：sky.js 云为烘焙顶点色、无逐档 tint 消费端 →
    云保持烘焙色（三层天空已表达逐档氛围）。
  - D4 天空渐变 2-stop→3-stop（uHor/uMid/uZen）；默认 mid≈mix(HOR,ZEN,0.45)
    近似旧曲线，game 模式观感微差，登记。
  - D5 笑笑阴影：mul-blend dapple quad 在深色土路上呈硬边黑方块 → 改径向 AO
    软影（树底 AO 同约定，alpha 0.55）。
  - D6 GL 底噪：每帧 2× INVALID_OPERATION(1282)，slice-40 旧构建两场景同在
    （git stash 实测对照），渲染/截图不受影响 → 门改基线回归（path 场景错误
    率 ≤ game 基线），不追根因。
  - D7 rain3d：3D 雨丝按 rainDensity/2 子集绘制（0.15..1 下限），game 模式
    draw(R) 全量零变化。
  - D8 iso/tactical 自由机位轨道环可能被路侧树遮挡（森林场景语义）；follow
    机位走廊（路 ±1.0m）由数学 keep-out 保证。
- gate：qa/slice41_test.js 47 断言（表契约/keep-out/无滑移/三元同变/自动循环/
  基线回归/perf）进 run-gates.bat；qa/s41_shots.js 12 图（3 验收 + 9 档天气）。

### U56 独立单文件动画：秋季山谷伐木半挂（autumn_valley_truck.html）
- 交付：`autumn_valley_truck.html`（单文件、零外部依赖、原生 WebGL2+GLSL）；
  与游戏构建隔离（不进 build.py、不改 index.html、不进 run-gates.bat）。
- 场景：3D Catmull-Rom 样条山间土路（LUT 弧长参数化 + 路带 ribbon + FS 轮辙）；
  程序化地形（value noise + 西崖/东台地/北雪峰/河槽/路廊雕刻）；秋阔叶树
  （实例化干+冠，5 档秋色）+ 松（合并锥层几何）+ 岩（实例化 blob），keep-out
  dRoad>7.5；瀑布 = 沿 terrainH 二分采样崖面的共享网格条带（列边界同排采样防裂缝）
  + 滚动条纹 FS + 底泡沫；河槽 ribbon + 流动/噪声/菲涅尔水 FS。
- 主体：伐木半挂 = 合并几何单 draw（驾驶室/ hood/格栅/保险杠/排气管/平板/原木堆
  ~16m）+ 10 只独立旋转轮（angle=里程/r）+ 自发光车头灯几何（HDR 色 >1 喂 bloom）；
  尘土 = 260 粒子池 CPU 积分（后轮接地spawn、-F+up+侧向初速、阻尼、生命淡入淡出），
  billboard 旋转 + 噪声 puff FS。
- 相机：26s 周期，斜前跟随（F*13+right*8.5+up6）↔ 正面居中（F*15.5+up3.9）
  smoothstep 平滑过渡，lookAt 目标同步 blend。
- 光与后处理：金色时段方向光 + 半球光 + 车头聚光（FS cone smoothstep + 距离衰减）；
  FBO RGBA8 → bright pass（阈值 0.82）→ 半分辨率可分离 blur ×2 → composite
  （ACES + bloom + vignette + sRGB）。
- 宿主通检五条：① 调色板线性空间 authored、composite 走 ACES/sRGB（坑 #22 算式内化）；
  ② attr 自定自洽 loc0-3 + 实例 loc4-6（坑 #20 不适用但登记）；③ 全 program 双 stage
  显式 highp + `#version 300 es`（坑 #13 规避）；④ 实例化逐帧 bufferSubData
  （坑 #21 登记，截图验证可见）；⑤ gate 自建 qa/valley_qa.js 15 断言 + perf + 三件套。
- 偏差/选择：D1 LDR RGBA8 FBO（无 float HDR 目标，SwiftShader 兼容），bloom 靠
  自发光 >1 与 bright 阈值；D2 卡车 s 至路末端回绕重置 8 并清粒子池（登记循环切点）；
  D3 尘土 wind=0 范式（独立文件、逐帧 bufferSubData，截图验证可见）；D4 QA 钩子
  `__VALLEY`（pause/step/freeCam/noCamUpdate/shot/project/truckDbg/dataDbg/vaoDbg）——
  shot 同任务 render(0)+toDataURL（preserveDrawingBuffer:false 下 toBlob 跨帧异步抓空）。
- gate：`node qa/valley_qa.js`（需 CDP 9224 + cap_server 9226）15 断言全绿、
  60 帧 0 GL 错误、0.35ms/帧（headless SwiftShader）。

### U57 秋季山谷 v2：九档天气表 + 水体强化 + QA 门扩到 17 断言
- 天气表：drizzle/overcast/storm_break/downpour/dusk/dawn/goldmist/clear/mist 九档，
  `__VALLEY.setWeatherKey` 驱动（未知键回落 overcast）；预设统一改雾色/雾密度/
  天空/湿度/雨密度/光色，湿度进地面与岩面湿斑。
- 水体：瀑幕共享条带沿崖面二分贴地 + UV 滚动（uT*(1.6+0.35)）+ 底泡沫；河槽
  ribbon 流动/噪声/菲涅尔；QA 用 readPx 采瀑幕像素网格断言滚动可见（max 差>2）。
- 门扩 `qa/valley_qa.js` 17 断言：boot 零异常 / 状态存活 / 默认 goldmist /
  轮无滑移精确（wheelAng==dist/r，误差<1e-6）/ 跨重载确定性（reset+step240 后
  fingerprintCore 一致）/ 水 UV 滚动 / 九天气 sky+fog+wet 三件套互异 / 未知天气回落 /
  雨密度梯度（dry=0、downpour=480）/ pause 冻结 / 画质循环 / 0 GL 错误 / fps≥30 /
  四张交付截图（v_iso/v_front/v_water/v_weather）。
- 新 QA 钩子：`reset()`（清零 simT/cam.t/s/dist + pause，供确定性对比）、`readPx`
  （同任务 render(0) 后 readPixels）、`fingerprintCore`、`rainDbg`、`waterDbg`、`th`。
- 修 bug：invert4 增广行宽越界（k<8 写穿 16 长数组 → 长度 20 全 NaN 矩阵 → 每帧
  1281，坑 #31）；太阳投影 w≤0 送 Inf 进 uniform2f（cw>0.001 保护，坑 #32）；
  stepWorld 改 tick 先于相机更新消一帧滞后（坑 #35）。
- 观感调参：雾密度 0.0038→0.0030、冠幅 blob 34→22 更疏、原木端面环色降黄、
  砾石 fbm 24→14 减条纹；交付机位 v_front 沿 -F*12、v_weather 侧向 R*11、
  v_water (48,·,22)→(24,5,58)。

### U58 天气能力接进游戏主场景（slice 42，用户选"给 PvZ 游戏加能力"）
- 前置：weather.js 9 档表 + R.setWeather rig 已在 path 场景生效（slice 41，
  别 session 建）；本 slice = 拆场景门，让 GAME 草坪同样消费。
- 五处改动：①天气键 T/,/. 全场景生效（拆 SCENE==='path' 门）②setScene 回
  game 保留已选天气（wx 在则 apply，不在则 boot mood）③renderer setRain/
  setWet 的 wet 归属门从 SCENE==='path' 改 R.wx!=null（天气拥有湿滑，任何
  场景）④game frame 加 Weather.tick(dt) + 雨丝改天气密度子集（wx 在）否则
  W 手动满场 ⑤HUD 加 ☁ 档名+auto 徽标。
- 消费链零新增：sky 三层色(:959-962)/fog(moodFog)/exposure(:1080)/wet+SSR
  本来就 scene-agnostic，拆门即全通——这是"rig 先行、消费后挂"的正面案例。
- 验收：probe_wx_game（wx-off 全 null vs downpour sky[0.12,0.16,0.21]/
  fog/wet0.9/rainV1 + HUD STORM + 双截图）；全 suite 绿 + perf 0.68ms。

### 坑 #37 headless 点击时序偶发（slice 42 实录）
全 suite 连跑时 slice10 "shovel removes plant" 偶发 fail（plants=2 未移除）；
同 build 单跑 8/8、链复现（slice2→5→6→10）8/8、再跑全 suite 全绿。归因：
headless SwiftShader 下 clickCell 的 pointermove pick 撞 rAF  stall 窗口，
hover 用旧矩阵 → 点击落空。**bisect 规程**：先 stash/build/链复现/重跑，
三次证据齐了才许怪代码改动；单次 fail 不构成回归证据。

### U59 skills 完整性审计法（用户指令"对照原项目看看 skills 是不是不对、不全"）
- 方法：HPT 12 模块逐个 ↔ pack 文件对表；缺族 = 漏。首轮审计结果：pack 只
  覆盖 5 族，漏 7 族（树/天空/雨/路模板/砖木纹理/SSR-kuh/音频）。
- 处置：补 pack 06-12（逐字节选 + 家族索引），pack/README 加 12↔12 映射表，
  catalog 加模块↔pack 映射节 + 来源索引扩行号。
- 有意不抄登记：rallycar/cockpit/gameplay_mobile（车族，pvz3d 无车）。
- 教训：**"全写 8 个 skill"当时的 pack 只挑了 5 族核心视觉**——审计要按
  模块清单对表，不能按"我觉得常用"挑；对表法已写进 catalog 映射节。

### U15 QA 取图链路（本项目自建，非 HPT 单元）
- 页内 `__PVZ3D.pushShot(name)`：canvas.toDataURL → fetch POST → `qa/cap_server.js`(9226) 落盘。
- gate bat 开头自起服务器；gate 脚本取图行已替换为 pushShot 三元式。

## 4. 坑总清单（踩过的都在这）

1. **跨 program 设 uniform 静默失效**：uniform location 是 per-program 对象；
   在 post program 绑定时给 scene program 的 location 设值 = GL 忽略。
   表现：wet/time 永远不生效。**setter 里先 useProgram 目标程序**。
2. **非索引 VAO 顶点错位**：pushCard 循环数 ≠ corners 长度 → 三角形跨卡 → 细丝。
3. **shader 程序不恢复**：drawSky 后不 useProgram(R.prog) → 场景全退化。
4. **alpha cut 不随距离收紧** → 远处 canopy 拉丝。
5. **CDP 大消息回传杀渲染进程**：toDataURL/captureScreenshot 经 Runtime.evaluate
   回传 ~4MB base64 会间歇崩 renderer（ws 断 → node 空事件循环静默 exit 0）。
   解法 = pushShot 页内推图；或 captureScreenshot + race 超时（仍不稳）。
6. **node 静默 exit 0**：ws 被对端关闭且无其他 handle → 事件循环空 → 退出码 0 无日志。
   诊断时给脚本加 keep-alive 或重定向到文件再 Get-Content。
7. **uniform 声明串写错 program**：FS 的 uniform 声明误加到 VS 串 → GLSL 编译错。
8. **程序化纹理助手作用域**：texgen 内没有裸 `makeRand`，要 `PV.makeRand`。
9. **build 刷盘竞态**：build 刚写完就读页面 → 读到旧 bundle 的假报错；复跑 probe 确认。
10. **山脊/天空壳盖住渐变**：backdrop 几何层要分层：dome(最远) < 山脊 < 云 < 场景。
11. **AO blend 污染 SSR alpha mask**：接触 AO 用普通 alpha blend 会乘掉 dst alpha；
    接受树底 mask 略弱，或改 blendFuncSeparate 保 alpha。
12. **pwsh/node -e 嵌套引号必炸**：探针一律写文件再跑；输出重定向到文件再读。
13. **跨阶段同名 uniform 精度**：FS 默认 mediump、VS 默认 highp；同名 uniform
    两边显式同精度（都 highp）才能链接通过。
14. **VAO 属性缓冲尺寸**：col/nor 缓冲必须 count*size 个 float；不足则 VAO
    状态无效，bindVertexArray/draw 抛粘性 1282 且静默不画（表现为露出下层的
    "黑带"假象）。排查法：getError 清队列后逐步重建 VAO 读每步 error。
15. **自引用平滑先取初值**：`x = (x===undefined?init:x) + (target - x)*k`
    首帧 delta 用到 undefined → NaN；且 `NaN||0` 静默归零，uniform 永远 0
    （表现为"功能不生效"）。正确：先 `const x0 = ...` 再用 x0 做 delta。
16. **probe 覆盖顺序**：同一 push 脚本写同名截图文件时，后跑的 probe 会覆盖
    先跑的；要对比两张图就先 Copy-Item 留副本（dbg_pause.png 惯例）。
17. **tint × atlas 色相相乘**：卡片 tint 与 atlas 叶色是乘法，粉 tint × 绿叶
    = 浑浊橙；要保色相必须给该物种独立 atlas 通道（blossom 族先例）。
18. **face-accumulated 法线未归一**：expandTpl/自建法线累加后模长 >1，任何
    法线门（苔冠/雪冠）前先归一，否则门限全饱和或全零。
19. **合并 bark VAO  stray 黑线**：slice 32 竹 culm / 绣球茎的 pushMesh 推送
    会在画面注入一条 ~20m 黑直线；bisect 证据：顶点全有限、逐 chunk 三角形
    扫描干净、NaN 扫描干净、rotX→rotZ 无效、同管线 cherry/larch/snag 管无副作用；
    根因未明，workaround = 删除该两类推送（`if (false)` 留档）。排查工具链已留：
    `F.dbgMarks`（pushMesh/pushMeshVC chunk 标记）+ `F.dbgT/C/S/Out` 缓冲钩子。
    **同族第二例**：slice 33 cliffSlab 两实例渲染为场景中心放射的淡色 quad
    星爆（noSlab A/B 实锤）；同样删除放置留档。两例共性待查：pushMeshVC/细管
    推送进入合并 VAO 后出现非局部大三角形。
20. **createMesh 与场景 VS attr 布局差**：HPT createMesh 的 loc1=normal/
    loc2=uv/loc3=color vs pvz3d 场景 VS loc1=color/loc2=normal/loc3=sway；
    instanced 消费前必须同 VAO 重指 1/2 号 attr（不报错只画错）。
21. **逐帧 instanced 不可见（上下文相关）**：tuft 实例在 G.draw（场景 FBO、
    深度开）内逐帧调用零像素，但帧间手动同参调用可见；gl 无新 INVALID_OPERATION、
    实例数据/VAO/divisor 均正确；同程序同 mesh 的 pebble（wind=0）逐帧正常。
    根因未明（疑与 FBO/深度/程序切换时序纠缠）；workaround = 合并静态草叶。
    排查钩子：包装 R.drawInstanced 读 getError before/after 可定位错误来源 pass。
22. **card pass tint 被亮度 boost 削成白**：leaf/blossom card 模式 FS 对 atlas
    `pow(rgb,1/2.2)*2.2` 再整体 pow2.2——中等 tint（如绣球蓝 0.5,0.62,1.0）
    乘完直接 clip 到 (1,1,1) 白：远看像"misplaced 白纸团"。解法 = tint 预暗化
    （0.25,0.32,0.60）让 boost 后落在 mid 色。移植 HPT tint 时必须连 FS boost
    链一起算，不能照抄 HPT 数值。
23. **视差投影 ≠ 实际位置**：close/iso 机位下 15-25m 外的西南林缘 prop 会投影
    到草坪视觉上（远物偏高）：验收"房子跟前"类抱怨必须用同机位 A/B（__noHydr
    重 init + setCam(snap)）确认归属，不能凭单张截图判位置。
24. **stance 锚点侧偏要用角色右向量，不是路面法线**：path.normalAt 随行走方向
    翻转（dir=-1 时左右互换），髋偏移却用右向量 (fz,-fx)——两侧相反时脚钉在
    反侧，limb 底 == 脚锚差恰 = 2×侧偏 0.075=0.15。植足锚点一律
    `[cx + fz*side*w, cz - fx*side*w]`（f = 朝向切线）。
25. **step(1) 紧循环 dt≈0 冻结步态**：main.js step() 每次重读 performance.now()
    作 t0，同一 eval 任务内连调 step(1) 时 lastT 已追平 → dt=0 → 角色 p 冻结、
    stance 转移永不发生（探针误报"无 stance 帧"）。step 需单调合成时钟
    （stepT = max(stepT+16.7, now)，帧内 i*16.7 递增）。
26. **实例属性只挂在 makeInstanced 内部 VAO**：用同数据的 plain makeMesh VAO 画，
    loc4-6 未启用 → iPos 读 generic 常量 (0,0,0,1)，全部实例堆原点、零报错
    （表现为"树/卡车/尘土集体消失"）；drawInst 必须 bind inst.vao。
27. **m4.trs 默认 scale**：三参调用 sx/sy/sz=undefined → Float32Array 转 0 → 零矩阵
    （仅 w=1），全顶点塌成一点；trs 必须默认 1。零矩阵不报任何 GL 错误。
28. **图元函数配对/循环结构 bug 静默丢几何**：pushCone tris 写成平铺 [p0,n0,p1,…]
    却按 [pos,nor] 对遍历 → v[0][0]=undefined→NaN 全弃；pushCyl caps 误插在 seg
    循环内 → 逐段重复顶点。NaN 在 JSON 序列化里显示为 null，排查先 findIndex。
29. **WebGL2 着色器首行必须 `#version 300 es`**：缺省回落 ES 1.00，layout/in/out
    全 syntax error（compile throw，页面 halt）。
30. **preserveDrawingBuffer:false 下帧外抓图抓空**：rAF 在两个任务间交换并清空
    drawing buffer；toBlob 异步回调必抓空（表现为全尺寸同字节数的纯色 PNG）。
    截图须同任务 render(0)+toDataURL（与 pushShot 同源）。
31. **增广矩阵行宽越界静默加长数组**：Gauss-Jordan 行操作按 k<8（8 宽增广行）写
    长度 16 的数组 → 索引 16..19 被写入、数组加长到 20 且全 NaN → uniformMatrix4fv
    每帧 1281。定位链：包装 gl 调用 + getError 记名字/参数长度/stack。
32. **透视除 w≤0 把 Inf 送进 uniform**：太阳点投影 clip.w≤0（太阳在相机后）→
    Inf/NaN 进 uniform2f = 1281。投影前判 cw>0.001，否则停屏幕外。
33. **readPixels 必须同任务内先渲染**：preserveDrawingBuffer:false 下合成后默认 fb
    被清空，跨任务读恒全 0；readPx 先 render(0) 再 readPixels（y 原点在下）。
34. **确定性对比要 reset 钩子**：boot 与探针之间 rAF 持续漂移 simT/cam.t，指纹对比
    必不等；提供 reset()（清零 simT/cam.t/s/dist + pause），门内仅用 step() 驱动比较。
35. **相机更新须在 tick 之后**：stepWorld 先 updateCamera 后 tick 会让相机滞后一帧
    车体状态，跨页指纹对历史敏感；改 tick→updateCamera 后跨页一致。
36. **pwsh 5.1 Get-Content 默认 ANSI**：抽 UTF-8 html/脚本做 node --check 必乱码
    误报语法错；一律 [System.IO.File]::ReadAllText / WriteAllText(UTF8 无 BOM)。

## 5. 验证与 QA 基建

- 静态：`node --check src/*.js`；`build.py` + `--check`。
- 动态：`qa/probe_boot.js`（boot 异常捕获）→ `qa/probe_push.js [nocanopy|rain]`
  （pushShot 落盘 dbg_iso_nc/dbg_close_nc）→ read_image 比对 `qa_out/cmp_hpt.png`。
- 门：`scripts/run-gates.bat`（49 断言 + perf < ~1ms）。
- 探针模式：写文件 → CDP ws 9224 → Runtime.enable + Page.enable +
  Page.reload{ignoreCache} + boot 轮询 → Runtime.evaluate returnByValue。

## 6. Skill 化草稿（将来整理）

- 触发词："抄/移植 HPT 单元"、"把某视觉技巧搬过来"。
- 流程 = §2 七步 + §3 recipe 表 + §4 坑清单预检。
- 输入：宿主项目根、HPT 根、目标单元名。
- 输出：src 改动 + gate 绿 + 截图比对 + DESIGN/PORTING 登记。
- 禁止：改 HPT 仓库、手改 index.html、缩水算法步数（AGENTS 零静默简化精神）。