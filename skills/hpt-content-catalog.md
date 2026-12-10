# hpt-content-catalog — HPT 内容单元目录（地貌/天气/雨潦，带源行号与移植状态）

## 触发
- "某地貌/某天气/雨滴倒影抄过来"、"HPT 里那个 XX 叫什么/在哪"
- 选目标移植单元时的查证索引

## 用法
本 skill 是**选料索引**：先查表拿源行号与字段表，再按
hpt-port-workflow 七步移植；不要求全移植（宿主场景按需取子集）。

## 一、7 大程序化地貌（track 模板，track_ground.js:93-99）
| id | key | 中文印象 | biome | special | 备注 |
|---|---|---|---|---|---|
| 0 | switchback_pass | 发夹弯山道 | 0 | rock_tunnel | 村落+花谷池 |
| 1 | alpine_peak | 雪峰铁桥 | 0 | arch_bridge |  riveted 抛物线钢拱 :2595-2651 |
| 2 | lakeside_loop | 高山湖湾 | 1 | stone_bridge | 湖岸芦苇+石拱 :2288-2310 |
| 3 | cliffside_edge | 暮雨云崖 | 0 | rock_tunnel | 悬崖云海+悬索栏杆 :61-63 |
| 4 | birch_valley | 金秋白桦林 | 3 | timber_bridge | 秋桦+木桁架 :2652-2666 |
| 5 | brick_quarry | 红砖采石 gorge | 1 | viaduct_gorge | 砖红 village+高架拱 :948-960 |
| 6 | bamboo_shrine | 竹林神社 | 2 | cedar_tunnel | 竹 climb+神社 pass |
- 地貌=模板+biome 生态继承+special  landmark 三段组合（:1504-1560 pacing 与
  biome 继承规则：桥/隧道继承前段 biome，ZERO 反生态混植）。
- pvz3d 现状：自有森林草坪场景，无赛道模板；可借 = biome 配色表与 special
  landmark 构件（桥 kit 已抄 U54）。

## 二、9 种动态天气（WEATHER_PRESETS，glsl_common.js:30-196）
| key | 行 | 特征字段要点 |
|---|---|---|
| drizzle | :31 | rainDensity .58 / wetness .74 / 冷灰天 |
| overcast | :50 | 雨天默认 / 中性灰 |
| storm_break | :68 | 云隙光 GODRAY / tyndall 强 |
| downpour | :86 | 暴雨 / sky uStorm=1（sky_backdrop:504） |
| dusk | :104 | 暮雨 / 暖紫低曝 |
| dawn | :122 | 晨雾 / 冷金低曝 |
| goldmist | :140 | 金雾 / tyndall 金 |
| clear | :159 | 晴朗 / uClear=1（:505） |
| mist | :178 | 山雾 / 高雾密度 |
- 字段契约（每 preset 同构）：dir/color/hemiSky/hemiGround/fogColor/skyZenith/
  skyMid/skyHorizon/cloudBright/cloudDark/tyndallColor/tyndallStrength/
  exposure/rainDensity/rainOpacity/wetness——移植时**整表照抄**，驱动源换成宿主
  事件即可；applyWeather 回退规则 :254（未知 key → overcast）。
- pvz3d 现状：只有 clear/mist 两档 mood + rain 开关 + uWet 湿滑链；
  9 档表是空白，抄整表 = 一次性增益最大单元。

## 三、镜头雨滴 / 水洼倒影（fx_rain.js + track_ground.js FS）
- 分层雨 streaks：fx_rain:484-498——near-lens 短快丝 + mid 细淡斜丝 +
  **ZERO far streaks**（远丝穿帮坑）；密度/不透明度走 weather preset 字段。
- 溅射池：splashParts :34/297-322（puddleBoost/depthFac 调制大小与初速）；
  mist plume 只在真正过水洼时发（:388 ZERO  stray 白点坑）。
- 水洼倒影 FS：track_ground:328-350——puddle mask + sampleRainyIBL +
  trussRefl（桥桁架倒影 smoothstep 遮罩 :344-346）。
- pvz3d 现状：地面 puddle+fresnel 湿滑模型已抄（renderer FS :220-221 uWet）；
  rain3d 模块 + 地面溅射 U31 已抄；9 档驱动已接进游戏场景（slice 42，U58）；
  **镜头丝/水洼 IBL 倒影未抄**（料体在 pack/08、pack/11）。

## 模块 ↔ pack 映射（2026-12-10 审计，12↔12 全覆盖）
| HPT 模块 | pack 文件 | 状态 |
|---|---|---|
| glsl_common.js | 01-weather-presets（天气表）+ 11-post-extras（质量档） | 已收 |
| track_ground.js | 02-bridge-kit（桥）+ 09-road-terrain（路模板/隧道 FS） | 已收 |
| blades_flowers.js | 03-tuft-flora | 已收 |
| textures.js | 04-texgen-sobel-masonry + 10-textures-family | 已收 |
| frame_post.js | 05-post-filter-chain + 11-post-extras（SSR/kuh） | 已收 |
| trees_foliage.js | 06-trees-landmarks | 已收 |
| sky_backdrop.js | 07-sky-backdrop | 已收 |
| fx_rain.js | 08-rain-water | 已收 |
| hud_audio.js | 12-audio-synth | 已收 |
| rallycar.js / cockpit_v4.js / gameplay_mobile.js | — | **有意不抄**（pvz3d 无车；要开车再抄） |

## 坑清单预检
- weather 表字段缺一个 → 该档天空/雾爆黑（整表同构是契约）
- 分层雨抄了 far 层 → 远景穿帮丝
- 水洼倒影无 mask 全地面反射 → 地面变镜子假
- 地貌 pacing 抄模板不抄 biome 继承 → 雪峰长竹林反生态

## 验收门
- 每档天气截图天空/雾/湿滑三要素同变；雨丝仅近中景；水洼仅 mask 区反射

## 来源索引
- 来源仓：https://github.com/MatikaneMeika/Hillpasstrail （public，AGPL-3.0，
  main；2026-12-10 与本地副本逐字节一致校验）
- track_ground.js:40-99/355-400/948-1014/2288-2666；glsl_common.js:30-277；
  fx_rain.js:34-523；sky_backdrop.js:271-359/499-505；hud_audio.js:435-480/2128；
  trees_foliage.js:142-269；textures.js:58-1116；frame_post.js:326-562/643-689