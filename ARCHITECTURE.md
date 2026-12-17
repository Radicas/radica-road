# Radica Road · 工程说明

H5 形态，Vite + TypeScript + Three.js。构建产物是**单个 HTML**，发布流程和以前完全一样。

## 现在状态

| 项 | 值 |
|---|---|
| 构建产物 | `dist/index.html`，562 KB，gzip 152 KB |
| Three.js | 0.160.0，已打包进产物（不再依赖 CDN） |
| 源码 | `src/game.ts` 3154 行（待拆）+ 3 个已拆模块 |

**关键：第一次迁移是纯搬运，游戏逻辑一行没改，产物字节一致。** 以后每次拆模块都照这个标准：拆完画面必须逐像素一致。

## 目标结构

```
src/
  core/
    config.ts      ✅ 可调参数（尺度、视距）
    util.ts        ✅ 纯函数（clamp/lerp/noise…）
    refs.ts        空 → scene/camera/renderer/各 Group 的唯一出口
    state.ts       全局可变状态（里程、速度、昼夜…）
  world/
    biomes.ts      ✅ 12 种地貌数据表
    terrain.ts     地形高度场
    road.ts        路面、标线、护栏
    props.ts       树/草/石/花/建筑（数量最大，优先做 InstancedMesh）
    sky.ts         天空、云、星空、鲸鱼
    lights.ts      灯光、夜间车灯、聚光
  vehicle/
    hero.ts        主角车建模
    cockpit.ts     座舱内饰
    traffic.ts     7 辆交通车
    eggs.ts        5 种彩蛋
  fx/
    particles.ts   浮尘/雪/萤火
    wonders.ts     流星雨/极光/巨月/蜂群
  audio/
    engine.ts      引擎声合成
    radio.ts       在线电台
    sfx.ts         音效
  ui/
    hud.ts         仪表、里程、提示
    touch.ts       触屏按钮
  game/
    drive.ts       物理与位姿
    camera.ts      三档视角
    cycle.ts       昼夜循环
    chunks.ts      分块流式生成
  main.ts          入口，调度上面全部
```

## 迁移顺序（按耦合度，从低到高）

1. **core/refs.ts + core/state.ts**：先把所有共享引用收成一个出口。这两块是后面所有拆分的前提。
2. `world/terrain.ts`、`world/road.ts`：只依赖 config/util，没有反向依赖。
3. `fx/*`、`world/sky.ts`：自包含的视觉层。
4. `world/props.ts`：代码量最大，拆的时候顺手换 `InstancedMesh`。
5. `vehicle/*`：四个独立对象，互不引用。
6. `audio/*`、`ui/*`：叶子节点，最后拆最省事。
7. `game/*`：主循环，最后动。

每拆一块的验收：`npm run build` → 起本地服务 → 开一把跑 6 秒 → 截图和拆之前对比。一致才提交。

## 约定

- **加内容不加代码**：新场景写进 `biomes.ts` 数组；新车型写进 traffic 的 `type` 表；新彩蛋写进 `EGG_KINDS`。代码层只认数据。
- **参数不写死在业务里**：手感相关的数字进 `config.ts`。
- **每个模块一个文件**：改一个功能只看一个文件，相当于 C++ 里一个编译单元。
- 提交粒度小：一次拆一块，一个 commit。
