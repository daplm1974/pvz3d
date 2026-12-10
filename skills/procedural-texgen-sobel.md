# procedural-texgen-sobel — 程序化贴图族与 sobel 法线移植

## 触发
- "程序化贴图/法线贴图/sobel 搬过来"、"贴图颜色不对/发白"

## 前置
- 宿主 texgen 基建（canvas2d + upload + 家族表 [name, albedoGen, nStrength, srgb]）
- 源项目贴图生成器与**消费链**（FS 里 atlas/boost/gamma 的完整算式）

## 步骤
1. **抄生成器**：albedo canvas 生成函数逐字移植（rng 种子、笔触层数照抄）。
2. **法线通道**：height = albedo luminance → wrap-aware sobel → tangent-space
   编码 (nx,ny,nz)*0.5+0.5；任意尺寸+alpha 透传版（HPT buildSobelNormalWithHeight）
   与方图 luminance 版并存留档。
3. **算消费链再定 tint**：宿主 FS 若对 atlas 做 `pow(rgb,1/2.2)*K` 再整体 pow2.2，
   源 tint 数值乘完可能 clip 到白（坑 #22）：解法 = tint 预暗化使 boost 后落 mid
   色。**移植颜色必须连 boost 链一起算，禁止照抄源数值。**
4. **strength 逐家族给**：nStrength 按材质质感给（草 1.6 / 土 3.0 / 碎石 2.4 /
   苔 2.2 量级），别全族一个值。
5. **sRGB 标记**：albedo 走 SRGB8_ALPHA8；法线/遮罩走 RGBA8 线性。

## 坑清单预检
- 坑 #22 tint×boost 削白（"misplaced 白纸团"类错觉的真因之一）
- 法线图错接 sRGB → 法线偏置全场发蓝
- sobel 不 wrap → 贴图接缝亮线
- VAO col 缓冲给 count 而非 count*3 → 粘 1282 静默不画（坑 #14 族）

## 验收门
- 家族表全族上传 0 error；特写机位见法线起伏；tint 家族截图色相正确

## 来源索引
- PORTING.md U49/U50、坑 #14/#22；源参照 HPT textures.js:948/1014