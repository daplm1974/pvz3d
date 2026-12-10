# glsl-link-precision-debug — 链接期精度/ uniform 报错排查

## 触发
- "Precisions of uniform X differ between VERTEX and FRAGMENT shaders"
- 任何 linkProgram 失败 / INVALID_OPERATION on uniform*

## 前置
- 报错 program 的两段 shader 全文、GL 错误原文

## 步骤
1. **读原文点名**：报错带 uniform 名；先确认该 uniform 在**两个 stage 都 active**
   （主 VS 声明但不用 → inactive → 不参与链接检查，这是"主程序能链、实例程序
   不能链"的常见假象）。
2. **对精度**：逐 stage 查声明处精度限定与默认 precision 语句（FS 常
   `precision mediump float`，VS 默认 highp）；同名 active uniform 精度必须逐字匹配。
3. **匹配仍报错 → 换名绕过**：VS 侧改独立名（uCamPosI）+ CPU 侧 getUniformLocation
   同步改名；语义相同、链接检查不再跨 stage 比对。实录：pvz3d slice 36 INSTLINK。
4. **uniform* 位置错程序**：`location is not from the associated program` = 把 A
   program 的 location 喂给 B program 激活期；boot 期给 iu 默认值时当前 active
   program 可能还是主 prog → 把默认值设置移到 useProgram(instProg) 之后或逐 draw 设。
5. **getErrorMessage 留档**：链接失败抛错点带行号，回源 src 确认构建产物是否含
   最新声明（grep 产物 index.html 防"改了 src 没进 bundle"假象）。

## 坑清单预检
- inactive uniform 不参与精度检查（别白改主 VS）
- highp/mediump 逐字匹配，vec3 继承 float 精度语句
- 产物 sha 对照：报错行号 + bundle sha 双确认

## 验收门
- boot 0 error；两 program 链接 PASS；页内手调 draw 路径可见

## 来源索引
- PORTING.md slice 36 实录（uCamPosI）、坑 #21 排查钩子段