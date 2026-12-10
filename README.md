# Forest Lawn PvZ3D

森林草坪上的 3D 植物塔防原型。零依赖单文件 WebGL2：构建产物只有一个
`index.html`（约 67 KB），无外部资源、无第三方库。

## 玩法

- 开局菜单选难度：简单 3 波 / 普通 5 波 / 困难 7 波（波次间隔与刷怪节奏不同）
- 左键拖拽 = 转视角；滚轮 = 缩放
- 种子卡片栏（或 1/2/3 键）选植物：豌豆 100☀ / 向日葵 50☀（产阳光）/ 坚果 50☀（肉盾）；
  每兵种独立冷却（3/6/12s），卡片变暗+遮罩表示冷却中
- X 键或铲子卡片 = 铲子模式，点击移除植物
- 点击黄色阳光球 = 收集 +25（天降 + 向日葵产出）
- 僵尸三兵种：普通 / 锥头（hp175）/ 跑步（快但脆）；波次混编随波数解锁
- 每行一台割草机：僵尸压线触发横扫清行；割草机用尽后再破线 = 输
- P 暂停；胜败后点击画面或按 R 重开（保留当前难度）

数值冻结表见 `docs/DESIGN.md`（ECON / WAVES / 兵种 / 关卡均在此登记，改数值先改表）。

## 构建

```
python scripts/build.py          # 生成 index.html
python scripts/build.py --check  # 字节级复现校验（sha256）
```

不要手改 `index.html`；所有源码在 `src/`，模块顺序在 `scripts/build.py` 的 `ORDER`。

## 测试门槛

游戏窗口需开着（`start-pvz3d.bat`，CDP 端口 9224）。窗口最小化也没关系：
测试走 `step(n)` 手动推帧，不依赖 rAF。

```
scripts\run-gates.bat   # 一键：build --check + slice2 + slice5 + slice6 + slice10 + slice11 + perf
```

单项：`node qa\slice2_test.js`（战斗 5）、`slice5_test.js`（机位/拾取 9）、
`slice6_test.js`（经济/波次/割草机/胜负 11）、`slice10_test.js`（兵种/冷却/铲子 8）、
`slice11_test.js`（菜单/暂停/卡片 9）、`perf_test.js`（负载 <33ms/帧）。
截图类：`qa\slice4_shot.js`、`qa\probe_ui_shot.js`（整页含 DOM UI），输出在 `qa_out\`。

## 模块地图

| 文件 | 职责 |
| --- | --- |
| common.js | 常量/网格/调色板/兵种/关卡/矩阵库/随机数 |
| arena.js | 草坪+泥土+森林地面 |
| mesh.js | 图元库：盒/四肢/quad/球/锥台/折叶（带静态合并数据） |
| texgen.js | 程序化 PBR：Canvas2D albedo + Sobel 法线（HPT textures.js 技术移植） |
| sky.js / forest.js / grass.js | 山脊+双色云+太阳盘 / 树环（HPT 同构叶簇卡片树冠+松塔轮枝+远树墙+树皮 VAO+接触 AO）/ 拱形草叶丛+花 Rosette |
| rain3d.js | 3D 雨丝（HPT fx_rain 精神，mod 循环下落） |
| audio.js / economy.js / waves.js | 音效 / 阳光 / 波次+难度配置 |
| house.js | 房子 + 每行割草机 |
| plants.js / zombies.js / combat.js | 植物五兵种(含寒冰减速/樱桃爆) / 僵尸四兵种(含铁桶) / 战斗+范围爆 |
| camera.js / renderer.js | 机位与拾取 / WebGL2 渲染（gamma+后期链 bloom/kuwahara/颗粒/雨滴/DOF+天空 dome+湿地面） |
| main.js | 输入、主循环、菜单/暂停/种子栏、测试钩子 `PV.__PVZ3D` |

## 已知取舍

- 森林地面几何的雾距离异常，用 unlit 直绘绕开（根因未追）
- 阴影为乘性贴图假阴影，未做 HPT 式阴影映射/SSR/kuwahara（成本权衡）
- 纹理仅地面族（草坪/泥土/苔藓）；植物僵尸为低模平色（风格选择）
- 割草机清行判定为距离窗（±0.7m），9m/s 下窗内 ≥4 帧，实际不漏

## 法律

玩法致敬植物大战僵尸，但名称、造型、音效全部原创程序生成，
不使用原作任何名称/美术/音乐资源。
## License

AGPL-3.0-or-later���� LICENSE�������ֿ� skills/pack ������
[MatikaneMeika/Hillpasstrail](https://github.com/MatikaneMeika/Hillpasstrail)
��AGPL-3.0��������Դ��ժ¼�����尴������Ʒͬ���ɹ������к�ָ����У���¼
�� skills/pack/README.md �� skills/hpt-content-catalog.md��
