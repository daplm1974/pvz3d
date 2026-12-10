# Pack 06 — 树木/灌木原型 + 地标建筑族（trees_foliage.js）

来源：Hillpasstrail `src/trees_foliage.js`（AGPL-3.0，MatikaneMeika/Hillpasstrail）。
pvz3d 对应：forest.js 自建树（不同实现）；本 pack 供"抄画法"对照。
核心思想：**变体参数化 + 卡片簇 + 黄金角**，一棵原型多实例散布不重样。

## buildPineVariant(v)（:142-222，逐字节选）
```js
function buildPineVariant(v) {
  const hScale = v === 0 ? 1.28 : (v === 1 ? 1.08 : 0.94);
  const wScale = v === 0 ? 0.88 : (v === 1 ? 1.06 : 1.24);
  const leanX  = v === 0 ? 0.12 : (v === 1 ? -0.16 : 0.18);
  const leanZ  = v === 0 ? 0.08 : (v === 1 ? -0.10 : 0.06);
  const seedBase = v * 29.7 + 3.1;
  const trunkParts = [
    makeCurvedTube([[0, -1.2, 0], [leanX * 0.6, 7.2 * hScale, leanZ * 0.5], [leanX * 0.25, 15.6 * hScale, -leanZ * 0.2]], 0.36 * wScale, 0.035, 7),
  ];
  const cardPos = [], cardBall = [], cardUv = [], cardOff = [], cardIdx = [];
  let vBase = 0;
  // 11 irregular drooping conifer whorls from lower skirt (y=2.3m) to sharp alpine spire (y=15.4m)
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1); // 0 = bottom, 1 = spire tip
    const ty = (2.3 + u * 13.0) * hScale;
    // Concave-conical spruce profile with irregular tier lengths
    const tierJitter = 0.82 + hash(seedBase + t * 17.3) * 0.36;
    const tierRad = (Math.pow(1.0 - u, 1.08) * 3.45 + 0.24) * wScale * tierJitter;
    const nBoughs = Math.max(4, Math.round(9 - u * 5));
    const tx = leanX * (0.6 * (1 - Math.abs(u - 0.5) * 1.4));
    const tz = leanZ * (0.5 * (1 - u));
    for (let b = 0; b < nBoughs; b++) {
      const ang = (b / nBoughs) * Math.PI * 2 + t * GOLDEN_ANGLE + (hash(seedBase + t * 41 + b * 7) - 0.5) * 0.42;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const bLen = tierRad * (0.78 + hash(seedBase + t * 53 + b * 11) * 0.42);
      const droop = (1.0 - u * 0.72) * (0.55 + hash(seedBase + t * 19 + b * 5) * 0.38);
      // Trim redundant inner 3D branch sub-tubes (baked into richer 2x2 twig+needle atlas -> faster GPU + fuller canopy!)
      if (t < 5 && b % 3 === 0) {
        trunkParts.push(makeCurvedTube(
          [[tx, ty, tz], [tx + ca * bLen * 0.52, ty - droop * 0.42, tz + sa * bLen * 0.52], [tx + ca * bLen * 0.92, ty - droop * 0.88, tz + sa * bLen * 0.92]],
            0.095 * (1 - u * 0.6), 0.025, 4
          ));
      }
      // Place 2-3 enlarged, richer feathery bough frond cards along each drooping bough
      const steps = u > 0.75 ? 1 : (u > 0.45 ? 2 : 3);
      for (let st = 0; st < steps; st++) {
        const sf = steps === 1 ? 0.65 : (0.36 + (st / (steps - 1)) * 0.66);
        const px = tx + ca * bLen * sf;
        const py = ty - droop * sf * sf + (hash(seedBase + t * 71 + b * 13 + st) - 0.45) * 0.28;
        const pz = tz + sa * bLen * sf;
        const cs = (1.38 + (1.0 - u) * 1.08) * (0.82 + hash(seedBase + t * 31 + b * 17 + st) * 0.38) * (st === steps - 1 ? 0.92 : 1.06);
        const rot = (hash(seedBase + t * 89 + b * 23 + st) - 0.5) * 1.15;
        const cr = Math.cos(rot), sr = Math.sin(rot);
        const quadId = Math.floor(hash(seedBase + t * 61 + b * 29 + st * 5) * 4);
        const u0 = (quadId % 2) * 0.5, v0 = Math.floor(quadId / 2) * 0.5;
        const corners = [[-0.55, -0.44], [0.55, -0.44], [0.55, 0.44], [-0.55, 0.44]];
        const uvs = [[u0, v0 + 0.5], [u0 + 0.5, v0 + 0.5], [u0 + 0.5, v0], [u0, v0]];
        // Normal points outward + upward for crisp alpine sunlit tips & deep shadowed undersides
        const nx = ca * 0.72, ny = 0.42 + u * 0.38 - (1 - sf) * 0.25, nz = sa * 0.72;
        const nl = Math.hypot(nx, ny, nz) || 1;
        const innerAO = Math.max(0.28, Math.min(1.0, 0.34 + sf * 0.48 + u * 0.28));
        for (let k = 0; k < 4; k++) {
          cardPos.push(px, py, pz);
          cardBall.push(nx / nl, ny / nl, nz / nl);
          cardUv.push(uvs[k][0], uvs[k][1]);
            cardOff.push((corners[k][0] * cr - corners[k][1] * sr) * cs, (corners[k][0] * sr + corners[k][1] * cr) * cs, innerAO);
          // ...indices + innerAO into card AO attribute (see source :203-222)
        }
      }
    }
  }
  // ...merge trunkParts + cards, return {pos, ball, uv, off, idx} (see source :222+)
}
```

## buildBroadleafVariant / buildShrubPrototype（:225-269，逐字节选）
```js
function buildShrubPrototype() {
  const trunkParts = [
    makeCurvedTube([[0, -0.25, 0], [0.18, 0.32, 0.10], [0.42, 0.72, 0.24]], 0.055, 0.02, 5, bark),
    makeCurvedTube([[0, -0.25, 0], [-0.22, 0.28, -0.14], [-0.48, 0.66, -0.28]], 0.052, 0.02, 5, bark),
    makeCurvedTube([[0, -0.25, 0], [0.06, 0.38, -0.22], [0.16, 0.78, -0.45]], 0.048, 0.018, 5, bark),
    makeCurvedTube([[0, -0.25, 0], [-0.14, 0.30, 0.24], [-0.30, 0.62, 0.48]], 0.045, 0.018, 5, bark),
  ];
  const clusters = [
    [ 0.00, 0.76,  0.00, 1.24, 0.76, 1.20, 30],
    [ 0.68, 0.54,  0.34, 0.92, 0.58, 0.88, 22],
    [-0.58, 0.50, -0.32, 0.88, 0.56, 0.86, 20],
    [ 0.14, 0.48, -0.58, 0.80, 0.50, 0.78, 16],
  ];
  return pushClusterCards(clusters, trunkParts, null, 73.1, 0.86);
}
```

## 地标/道具原型索引（同文件，按行号取用）
| 原型 | 行号 | 用途 |
|---|---|---|
| buildThreeCutRockGeo / Pebble / CliffSlab | :272/:321/:342 | 三切面岩石族（0 重复副本） |
| buildCabinGeo | :508 | 林间小屋 |
| buildRallyArchGeo / Flag / TireBarrier / StreetLamp / Tent | :741/:818/:843/:858/:877 | 赛道道具族 |
| buildBambooClusterGeo | :907 | 竹丛 |
| buildStoneLanternGeo | :959 | 石灯笼 |
| buildUtilityPoleGeo | :1151 | 电线杆 |
| buildHydrangeaGeo / SakuraTree / YellowLarch / BareDeadwood | :1181/:1230/:1251/:1271 | 花树/落叶木 |

**移植要点**：卡片法线"外+上"（ny 随高度升）→ 阳面亮、底面暗；innerAO 随
sf/u 渐深 → 丛内自遮蔽；2x2 atlas quadId 随机 → 单 atlas 多形态。