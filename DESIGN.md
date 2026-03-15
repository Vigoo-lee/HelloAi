# 飞机大战（Web 版）— 工程设计文档

## 1. 项目概述

### 1.1 项目名称与定位
- **名称**：飞机大战 - Web 版（web-plane-shooter）
- **类型**：基于原生 JavaScript 的浏览器竖版射击游戏
- **技术栈**：HTML5、CSS3、Canvas 2D、Web Audio API、无框架

### 1.2 功能概要
玩家控制一架飞机在画布内移动，发射子弹击落敌机；敌机从上方生成并下落，触底或撞到玩家会扣血。通过积分购买飞机等级与技能（炸弹、护盾），支持难度选择、暂停、音效与音量调节。

---

## 2. 工程结构

```
HelloAi/
├── index.html      # 入口页面与 UI 结构
├── style.css       # 全局样式与 HUD/覆盖层样式
├── main.js         # 全部游戏逻辑（约 1300 行）
├── package.json    # 项目配置（仅 serve 脚本，无依赖）
├── DESIGN.md       # 本设计文档
└── README.md       # 项目说明（如有）
```

- **单页应用**：一个 HTML 入口，一个主样式文件，一个主脚本文件。
- **无构建**：直接通过 `npx serve .` 或任意静态服务器打开即可运行。

---

## 3. 架构设计

### 3.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                        index.html                            │
│  (DOM: 画布、HUD、覆盖层、按钮、下拉框、音量等)                  │
└───────────────────────────┬─────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                     setupGame() 入口                          │
│  绑定 DOM、创建 Game、挂载事件（键盘/指针/按钮/音量/难度）       │
└───────────────────────────┬─────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                        Game 类                               │
│  状态机(idle/running/over)、主循环、碰撞、生成敌机、UI 更新      │
│  依赖: InputHandler, Player, StarField, AudioManager,        │
│        Enemy[], Bullet[], Particle[], Shockwave[]             │
└─────────────────────────────────────────────────────────────┘
```

- **Game** 为中枢：持有画布、上下文、输入、玩家、星空、音频、敌机/子弹/粒子/冲击波等，并驱动 `update()` / `draw()` 与 `requestAnimationFrame` 主循环。
- **UI** 通过 `Game.ui` 传入的 DOM 引用更新（分数、血量、等级、商店按钮状态、提示文案等），覆盖层（开始/结束）由 `ui.showGameOver()` 等控制显示。

### 3.2 状态机

| 状态     | 说明 |
|----------|------|
| `idle`   | 未开始，显示开始覆盖层，星空动画与提示文案 |
| `running`| 游戏中，主循环运行，可暂停 |
| `over`   | 游戏结束，显示结束覆盖层与最终得分 |

状态仅在 `Game.start()` 与 `Game.gameOver()` 中切换；`running` 下通过 `this.paused` 区分暂停/运行。

### 3.3 主循环与时间步

- **idle**：`requestAnimationFrame(idleLoop)` 只更新并绘制星空 + 提示文字。
- **running**：`Game.loop(timestamp)` 中：
  - `delta = (timestamp - lastTime) / 1000`，并夹紧到最大约 `1/30` 秒，避免长时间失焦后单帧过大；
  - 先 `update(delta)` 再 `draw()`；
  - 若仍为 `running`，再次 `requestAnimationFrame(loop)`。

所有运动、冷却、生成间隔均按 `delta` 与难度系数缩放，保证不同帧率下行为一致。

---

## 4. 核心模块说明

### 4.1 InputHandler（输入处理）

- **职责**：统一键盘与指针的“按下/抬起”，转化为布尔或集合状态，供 Game/Player 查询。
- **键盘**：
  - 方向键 / W A S D：写入 `keys` Set（小写），用于 `isLeft/isRight/isUp/isDown()`。
  - 空格：`shooting = true/false`（按住连射）。
  - Q：`bombPressed = true/false`（炸弹技能，需已购买）。
- **指针**：在 Game 构造中，画布 `pointerdown` 置 `input.shooting = true`，`window.pointerup` 置为 `false`。
- **防默认**：对上述按键调用 `e.preventDefault()`，避免滚动等。

### 4.2 AudioManager（音效）

- **职责**：基于 Web Audio API 的程序化音效，无外部音频文件。
- **能力**：`ensure()` 创建 AudioContext 与主 Gain；`setEnabled/setVolume` 控制开关与音量；`beep()` 正弦/方波/三角/锯齿 + 包络；`noise()` 带通滤波噪声；`play(name)` 按名称播放预设音效。
- **音效名称**：`shot`（射击）、`hit`（命中）、`explode`（击毁）、`levelup`（升级）、`buy`（购买）、`bomb`（炸弹）、`damage`（受伤）。
- **节流**：`shot` 限制间隔约 55ms，避免连射时音效过密。
- **策略**：首次用户交互（pointerdown/keydown）时通过 `primeAudioOnce()` 调用 `setEnabled(true)`，满足浏览器自动播放策略。

### 4.3 Bullet（子弹）

- **属性**：位置 `(x,y)`、速度 `speed`（向上为负 Y）、半径、`active`。
- **行为**：`update(delta)` 仅做匀速上移，出屏顶部则 `active = false`；`draw(ctx)` 绘制渐变椭圆与发光。

### 4.4 Particle（粒子）

- **属性**：位置、速度 `(vx,vy)`、剩余寿命 `life`、大小、颜色、发光参数。
- **行为**：`update(delta)` 移动、阻力衰减、寿命递减，寿命≤0 则 `active = false`；`draw` 按寿命插值透明度与大小。用于爆炸、升级光效等。

### 4.5 Enemy（敌机）

- **属性**：位置、速度、血量 `hp`、尺寸 `size`、`active`、`reachedBottom`（是否因飞出底部而失效）。
- **行为**：`update(delta, difficultyFactor, canvasHeight)` 下落、轻微左右摆动（sin），超出底部则置 `reachedBottom = true` 并 `active = false`；`draw` 绘制红色菱形敌机与中心暗部。部分敌机按概率生成为“坦克”（hp=3、更大尺寸）。

### 4.6 Player（玩家飞机）

- **属性**：位置、尺寸、速度、子弹数组、射击冷却、无敌时间、等级(1–3)、血量/最大血量、是否拥有炸弹/护盾、炸弹冷却、回调 `onShoot`。
- **移动**：由 `InputHandler` 的 isLeft/isRight/isUp/isDown 驱动，速度按难度系数缩放，边界限制在画布内。
- **射击**：`shooting` 为真且冷却≤0 时调用 `shoot()`，按等级生成 2/3/5 颗子弹，并触发 `onShoot()`（用于播放射击音效）；冷却时间随难度系数变化。
- **等级**：1 级双弹、2 级三弹、3 级五弹；射速间隔依次缩短（0.18 / 0.14 / 0.11 秒）。
- **伤害**：`applyDamage(amount)` 在无敌时间內不扣血；若已买护盾则伤害减半（至少 1）；扣血后设置无敌时间（护盾更长）。
- **碰撞体**：`getHitBox()` 返回矩形，用于与敌机碰撞检测。

### 4.7 StarField（星空背景）

- **职责**：生成多颗星点，持续向下滚动，营造纵深感。
- **实现**：星点数组，每帧 `y += speed * delta`，出底后重置为顶部新星；`draw` 用径向渐变绘制每颗星。

### 4.8 Game（游戏主控）

- **构造**：接收 `canvas` 与 `ui` 对象，创建 InputHandler、Player、StarField、AudioManager，绑定画布 pointer 事件，初始化敌机/粒子/冲击波数组与状态（idle、难度、分数等）。
- **难度**：`difficultyFactor`：easy 0.85、normal 1、hard 1.35；再乘 `levelDifficultyFactor`（随玩家等级 1/2/3 提高敌机强度与漏怪伤害）。
- **分数**：`score` 为当前可用积分（商店会扣）；`totalScore` 为累计得分（只增不减），用于自动升级判定（每 500 分自动升 1 级，上限 3）。
- **敌机生成**：`enemySpawnTimer` 递减，≤0 时 `spawnEnemy()` 一次并重置间隔；间隔与敌机速度、坦克概率均受难度与等级影响。
- **碰撞**：
  - 子弹与敌机：圆形距离检测，命中则扣敌机 hp，hp≤0 则击毁（加分、爆炸粒子、震动、音效），否则只加少量分与小型爆炸。
  - 玩家与敌机：矩形与圆形近似检测，无敌时间内不判；撞上则敌机消失、玩家 `applyDamage(collisionDamage)`，爆炸与震动；若玩家 hp≤0 则 `gameOver()`。
- **漏怪**：敌机从底部离开（`reachedBottom`）时按数量与难度对玩家造成 `bottomDamage` 扣血，可导致 gameOver。
- **炸弹技能**：Q 或右键触发 `tryUseBombSkill()`：清空当前敌机、加少量分、长冷却、播放炸弹音效与全屏震动、玩家处大爆炸与冲击波。
- **商店**：积分购买 2/3 级飞机、解锁炸弹(800 分且≥2 级)、解锁护盾(1200 分且≥3 级)；`updateUI()` 中刷新按钮可用状态与文案。
- **暂停**：`togglePause()` 切换 `paused`；循环中若暂停则只做粒子/震动/闪光的衰减与绘制暂停遮罩。
- **绘制顺序**：清屏 → 星空 → 敌机 → 玩家（含其子弹）→ 粒子 → 冲击波 → 暂停遮罩/等级闪光覆盖。

---

## 5. UI 与交互

### 5.1 页面结构（index.html）

- **header**：标题“飞机大战”与操作说明（方向键/WASD、空格/点击发射）。
- **HUD（.hud）**：
  - 积分、血量数值与血条、飞机等级、难度下拉、声音开关与音量滑块、暂停按钮；
  - 积分商店：购买 2/3 级、自动升级说明；
  - 超级技能：解锁炸弹(Q)、护盾及说明与冷却提示。
- **游戏区域**：`.game-board-wrapper` 内嵌 `#gameCanvas`（480×720）、开始覆盖层、结束覆盖层。
- **footer**：版权/说明文字。

### 5.2 事件绑定（setupGame 内）

- 难度：`difficultySelect.change` → `game.setDifficulty()`。
- 开始/再来一局：隐藏对应覆盖层、设置难度、`game.start()`，并 `primeAudioOnce()`。
- 商店与技能按钮：检查状态与积分后扣分并设置 `player.hasBombSkill` / `hasShieldSkill` 或 `buyLevel()`，再 `updateUI()`。
- 暂停：按钮与键盘 P 调用 `game.togglePause()`。
- 音效：开关按钮切换 `audio.setEnabled()`；滑块改变 `audio.setVolume()`。
- 鼠标控制飞机：`canvas.pointermove` 时根据画布坐标换算更新 `player.x/y` 并做边界限制。
- 右键：`contextmenu` 阻止默认并调用 `tryUseBombSkill()`。

### 5.3 样式要点（style.css）

- **变量**：`--bg`、`--accent`、`--danger`、`--text-main` 等，用于主题统一。
- **布局**：`.game-main` 为两列网格（HUD | 画布），小屏下单列且 HUD 在下。
- **视觉**：深色背景、渐变边框与光晕、圆角、阴影，血条低血量时变红（`.hp-bar-fill.low`），按钮禁用态灰度与透明度。

---

## 6. 数据流与关键参数

### 6.1 分数与等级

- 击毁敌机：+10 分；仅命中未毁：+3 分；炸弹清屏：每敌最多约 6 分，总上限 80。
- `totalScore` 每达到 500 的倍数且未满 3 级则自动升 1 级并播放 levelup。
- 购买 2 级 500、3 级 1000；炸弹 800、护盾 1200，均从 `score` 扣除。

### 6.2 伤害与生命

- 玩家最大血量 100；与敌机碰撞一次 `collisionDamage = 24`；敌机触底每只 `bottomDamage = 8`（再乘难度与等级系数）。
- 护盾：受伤减半（至少 1），且无敌时间更长（1.6 秒）。

### 6.3 难度与生成

- 难度影响：敌机速度、生成间隔、触底/碰撞伤害、坦克出现率等均乘 `difficultyFactor` 或 `levelDifficultyFactor`。
- 敌机生成间隔有随机与下限（如 0.4 秒），避免极端情况下过于密集。

---

## 7. 扩展与维护建议

- **模块化**：可将 `InputHandler`、`AudioManager`、`Player`、`Enemy`、`Bullet`、`Particle`、`StarField`、`Game` 拆成独立文件，用 ES Module 或打包器组织，便于单测与复用。
- **配置外置**：将难度系数、伤害值、价格、冷却时间、音效参数等抽到 `config.js` 或 JSON，便于调参与做更多难度档位。
- **存档/排行榜**：使用 `localStorage` 或后端保存最高分、设置（音量、难度偏好）。
- **可访问性**：为关键按钮与 HUD 增加 `aria-label`、焦点顺序与键盘可操作性，便于无障碍使用。
- **移动端**：当前已有指针移动控制；可增加虚拟摇杆或固定按键区域，并处理触摸防止误触（如防止与右键炸弹冲突）。

---

## 8. 依赖与运行

- **运行**：`npm start` 或 `npx serve .`，在浏览器打开提示的地址（如 http://localhost:3000）。
- **依赖**：无第三方库；仅需支持 ES6+、Canvas 2D、Web Audio API 的现代浏览器。

---

*文档版本：1.0 | 与代码状态对应：main.js 全量阅读后整理*
