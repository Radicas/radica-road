# Radica Road · 工程说明

H5 形态 · Vite + TypeScript + Three.js 0.160
构建产物是**单个 HTML**，发布流程不变。

```
npm run dev        # 开发，热更新
npm run build      # 出 dist/index.html（单文件）
npm run typecheck  # 类型检查（目前大部分模块还是 @ts-nocheck）
```

## 结构

| 文件 | 行 | 职责 |
|---|---:|---|
| `src/game.ts` | 358 | **主循环 + 启动**。只做调度，不放内容 |
| `src/world/chunk.ts` | 662 | 地形 / 路面 / 道具 / 地标，分块流式生成 |
| `src/vehicle/eggs.ts` | 328 | 5 种彩蛋 + 键盘输入 |
| `src/vehicle/traffic.ts` | 321 | 7 辆交通车 + 碰撞 |
| `src/vehicle/cockpit.ts` | 246 | 座舱内饰（仪表 / 方向盘 / 中控屏） |
| `src/vehicle/hero.ts` | 220 | 主角车建模 |
| `src/audio/radio.ts` | 201 | 在线电台 + 本地导入 |
| `src/fx/wonders.ts` | 183 | 流星雨 / 极光 / 巨月 / 蜂群 |
| `src/fx/hearts.ts` | 330 | 生命值（♥ 3~10 颗）：撞车 −1 / 1.6s 无敌；安全驾驶 1400m、新明信片、小红心拾取、擦肩 5 连击回心；抛锚休整 |
| `src/world/sky.ts` | 146 | 天空 / 云 / 星空 / 鲸鱼 / 海面 |
| `src/vehicle/headlights.ts` | 125 | 夜间车灯：光斑 + 光锥 + 聚光 |
| `src/core/geom.ts` | 115 | 超椭圆放样、模板几何、合并器 |
| `src/audio/sfx.ts` | 98 | 一次性音效 |
| `src/world/path.ts` | 71 | 道路曲线、地形高度（纯函数） |
| `src/audio/engine.ts` | 61 | 引擎声合成 |
| `src/ui/hud.ts` | 48 | 仪表、里程、提示 |
| `src/world/biomes.ts` | 47 | **12 种地貌数据表** |
| `src/core/materials.ts` | 44 | 共享材质 |
| `src/core/state.ts` | 43 | **全局可变状态，只此一份** |
| `src/fx/particles.ts` | 34 | 浮尘 / 雪 / 萤火 |
| `src/world/lights.ts` | 25 | 主光源 |
| `src/core/util.ts` | 22 | clamp / noise 等纯函数 |
| `src/core/refs.ts` | 20 | scene / camera / renderer 唯一出口 |
| `src/core/config.ts` | 7 | 可调参数 |
| `src/rv/parts.ts` | 60 | **房车改件目录（数据表）**：5 个必需件 + 6 个装饰件 + 成长阶段 |
| `src/rv/store.ts` | 55 | 房车改件状态：加载 / 安装 / 存档 `radica_road_rv_v1` / 订阅（零 UI 依赖） |
| `src/rv/models.ts` | 230 | 改件程序化建模（`buildAttachment(id)`）+ 路上改件箱 `buildCrate(part)` |
| `src/rv/visuals.ts` | 60 | 已装改件 → 车上真实模型开关 + 彩灯呼吸动画 |
| `src/rv/pickups.ts` | 90 | 沿途改件箱：生成 / 浮动 / 碰撞拾取自动装车 |
| `src/ui/garage.ts` | 100 | 修车开场 UI：点零件 → 装车 → 装齐点火出发 |
| `src/vehicle/hero.ts` | 330 | 主角车：高顶房车（旧壳/翻新车壳两套）+ 灯/轮/支车砖挂点 |

总计 3425 行，切分前后**画面像素级一致**，逻辑零改动。

## 加内容往哪加

| 想加什么 | 改哪里 |
|---|---|
| 新地貌 / 新风景 | `world/biomes.ts` 加一项 |
| 新车型 | `vehicle/traffic.ts` 的 `makeVehicle` 加一个 type |
| 新彩蛋 | `vehicle/eggs.ts` 的 `EGG_KINDS` + 一个 `makeXxx` |
| 新道具（树、石头、建筑） | `world/chunk.ts` 的道具生成段 |
| 新地标 | `world/chunk.ts` 的巨型地标段 |
| 新电台曲目 | `audio/radio.ts` 的 `RADIO` 数组 |
| 新 HUD 元素 | `ui/hud.ts` + `src/style.css` |
| 明信片寄语 / 路边留言牌文案 | `core/notes.ts`（12 条，和地貌一一对应） |
| 加房车改件 / 新装饰 | `rv/parts.ts` 加一条数据 + `rv/models.ts` 的 `buildAttachment` 加一个 case（UI/掉落/存档/可视化自动生效） |
| 改修车必需件 / 成长阶段 | `rv/parts.ts` 的 `CORE_PARTS` / `RV_STAGES` |
| 改改件掉落节奏 / 判定范围 | `rv/pickups.ts` |
| 改修车开场界面 | `ui/garage.ts` + `index.html` 的 `#garage` + `style.css` |
| 调手感 / 尺度 | `core/config.ts`、`core/state.ts` |

## 给手机休闲玩家做的适配（`ui/postcards.ts` 等）

- **不用踩油门**：`game.ts` 自动加速；竖屏时相机略抬高拉远、追随更紧，停着和开起来车的大小差不多。
- **一根手指**：`audio/sfx.ts` 在 canvas 上监听滑动（相对按下点的横向位移 → `state.steerX`），无虚拟按键；两侧夹在护栏以内（`latLimit = ROAD_HALF - 0.1`）。
- **没有失败**：撞车只 `speed*0.86` + 轻震 + 提示文案，1.3s 冷却。
- **过关奖励**：穿过一片地貌（`biomeIdx` 递增）→ 把上一片地貌的明信片奖励给玩家；已收过不打扰。`state.paused` 冻结世界。
- **存档**：`localStorage["radica_road_save_v1"] = { cards: {biomeIdx: ts}, bestDist }`；房车改件独立存 `localStorage["radica_road_rv_v1"] = { parts: [id...], v: 1 }`。
- **房车修车开场**：首次点开始先到车库，点 5 个必需件（轮胎/引擎/蓄电池/方向盘/车灯）装到旧车架上，装齐自动点火上路；之后沿途开过发光改件箱自动拾取安装 6 个装饰件（车顶架/遮阳棚/太阳能板/彩灯/花箱/音响）。
- **留言牌**：`world/chunk.ts` 的 `addNoteSign()`，每 2 个 chunk 一块，Canvas 贴图按文案缓存材质。

## 约定

1. **共享状态只走 `core/state.ts`**，不要新增跨模块的可变全局。ESM 的 import 是只读绑定，跨模块赋值会直接构建失败——这是故意的保护。
2. **场景对象只从 `core/refs.ts` 拿**，不要在别处 `new THREE.Scene()`。
3. **每个模块只 import 自己要用的**，出现循环依赖要当作设计问题处理。
4. 每次改完 `npm run build`，跑 6 秒截图对比，一致再提交。

## 性能现状

| 指标 | 优化前 | 现在 |
|---|---:|---:|
| draw call（第三人称） | 241 | **104** |
| 三角形 | 73.6 K | 66 K |
| 每辆车 | ~20 mesh | **2 mesh**（车身 + 轮组） |

做法（`vehicle/traffic.ts` 的 `compactVehicle()`）：
1. 车身所有零件按"受光 / 自发光"两类合并，颜色全部转成顶点色 → 每辆车只剩 **2 个 draw call**。
2. 四个轮子合成一个 `InstancedMesh`，每帧写 4 个矩阵，轮子照常转。
3. 材质分两种共享实例（`BODY_M` / `LAMP_M`），不再每辆车 new 材质。

植被**不**用 InstancedMesh：`core/geom.ts` 的 `Builder` 已经把整个 chunk 的植被烘焙成 1 个几何 + 顶点色，一个 chunk 只有 3 个 draw call，比实例化更省。

座舱内饰**暂不合并**：试过 `compactStatic`，draw call 降了但木纹/缝线细节被吃掉，不值得，回滚了。

## 下一步（按优先级）

1. 彩蛋/彩蛋模型的 draw call 还是逐个 mesh，可以套用同样的合并手法。
2. 逐模块摘掉 `@ts-nocheck`，先摘 `core/*`，类型最省事收益最大。
3. 电台加本地缓存兜底，断网不至于只剩引擎声。
4. 存档结构（localStorage），给"让人想一直开下去"做地基。
