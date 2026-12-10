# webgl2-instancing-port — 实例化几何移植与排查

## 触发
- "实例化/instanced 移植"、"把源项目的草/石头/ tuft 池搬过来"
- 任何"N 个重复几何一次 draw"需求

## 前置
- 宿主已有 createMesh/createInstancedMesh 或等价 VAO+divisor 基建
- 源项目 tuft/实例池代码（位置池 dataA=xyz+scale，实例池 dataB=yaw/width/
  species/tint 式四通道）

## 步骤
1. **模板几何归一**：单件几何缩到 h=1，风权重/高度权重走独立 attr（float 通道）。
2. **实例池填充**：dataA[o]=x,y,z,scale；dataB[o]=yaw, widthScale, species, tint；
   池上限 guard（`n < MAX`）。
3. **attr 布局对表**：源 createMesh 的 loc 分配（常 loc1=normal/loc2=uv/loc3=color）
   与宿主场景 VS（常 loc1=color/loc2=normal/loc3=sway）**逐位对表**，不同则
   createInstancedMesh 之后同 VAO 重指 1/2 号 attr——不重指不报错、只画错。
4. **索引几何走 drawElementsInstanced**，非索引走 drawArraysInstanced；IBO 16/32 位
   自适应。
5. **wind=0 安全范式**：宿主若存在"逐帧 wind=1 实例不可见"类未明 artifact
   （坑 #21），先让新消费者走 wind=0 路径落地，wind 技巧留 dormant 分支。
6. **排查钩子**：包装 drawInstanced 读 gl.getError before/after，定位错误来源 pass；
   帧间手动同参调用 vs 逐帧调用对照，区分"数据错"与"上下文错"。

## 坑清单预检
- 坑 #20 attr 布局差（静默画错）
- 坑 #21 逐帧 instanced 不可见（上下文相关：FBO/深度/程序切换时序疑因未明）
- divisor 属性是 VAO 态：换 VAO 重绑后确认 divisor 还在
- 实例 buffer upload 用 subarray(0, n*4)，池尾垃圾数据会画飞

## 验收门
- 实例数 == 放置数（页内 dump dataA 核对）
- 两机位截图见实例几何；gate 全绿

## 来源索引
- PORTING.md U44-U53、坑 #20/#21；源参照 HPT blades_flowers.js:269-346