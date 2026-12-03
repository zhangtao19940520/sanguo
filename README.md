# 新三国霸业

基于 React、TypeScript、Vite 和 Zustand 的三国题材浏览器策略游戏。选择剧本与君主，经营城池、招揽武将、调配军团，通过月度策略与战棋攻防扩张势力。

项目为纯前端应用，无需配置后端或数据库。当前入口为 `src/main.tsx` → `src/startup/Startup.tsx` → `src/baye/App.tsx`。

## 项目缘起

这个项目源于一位三国迷的童年记忆与长久热爱。步步高学习机上的《三国霸业》，是记忆中反复征战的经典；《三国志11》，则让经营城池、排兵布阵与逐鹿天下有了更多想象。两款游戏的影响与熏陶，最终促成了这次动手创作。

我想做一次带着个人偏好的“缝合”：借鉴两款游戏各自的长处，尝试改善游玩中留下的遗憾，再融入现代化的 UI 设计与视听体验。希望在熟悉的三国世界里，既能重温童年运筹帷幄的乐趣，也能感受更符合今天习惯的画面与交互。

## 游戏特色

- **四卷风云**：从董卓弄权、曹操崛起、赤壁之战到三足鼎立，选择不同年代与君主开启征程。
- **经营三十八城**：开垦、经商、治理、出巡，兼顾人口、民忠、钱粮与防灾。
- **招贤与用兵**：搜索人才、招降武将、赏赐装备，征兵配兵、调动驻将，为出征积累实力。
- **月度策略**：为武将安排行动，推进月份结算，查看执行回报、税粮收入和灾情。
- **军团委任**：划分辖城、任命军团长，配置内政策略与防守方式。
- **战棋攻防**：六类兵种、三十种计谋，结合地形、天气、粮草与武将能力展开交锋。
- **山水视听**：水墨山河、城池舆图、武将头像，配合场景音乐、音效与战斗演出。

## 游戏截图

以下 9 张图片重新截取自当前本地版本，统一使用 1440 × 960 视口；战斗图使用本地战斗演示场景，其余图片来自正常游戏流程。点击图片可查看大图。

| ① 主菜单 | ② 选择时代 | ③ 选择君主 |
| --- | --- | --- |
| [![主菜单：新君登基与重返沙场](.github/screenshots/main-menu.jpg)](.github/screenshots/main-menu.jpg) | [![选择时代：四大剧本](.github/screenshots/period-selection.jpg)](.github/screenshots/period-selection.jpg) | [![选择君主：人物与初始领地预览](.github/screenshots/ruler-selection.jpg)](.github/screenshots/ruler-selection.jpg) |
| **④ 天下舆图** | **⑤ 城池与武将** | **⑥ 势力总览** |
| [![天下舆图：城池分布与内政入口](.github/screenshots/world-map.jpg)](.github/screenshots/world-map.jpg) | [![城池详情：内政指标与在任武将](.github/screenshots/city-officers.jpg)](.github/screenshots/city-officers.jpg) | [![势力总览：各方领地、武将与兵力](.github/screenshots/force-overview.jpg)](.github/screenshots/force-overview.jpg) |
| **⑦ 军团管理** | **⑧ 存档管理** | **⑨ 战棋攻防** |
| [![军团管理：辖城委任与军团策略](.github/screenshots/corps-management.jpg)](.github/screenshots/corps-management.jpg) | [![存档管理：保存与读取征程](.github/screenshots/save-management.jpg)](.github/screenshots/save-management.jpg) | [![战斗演示：战场地形、部队与行动界面](.github/screenshots/battle.jpg)](.github/screenshots/battle.jpg) |

## 开始征程

1. 在主菜单选择「新君登基」，依次选择时代和君主，确认开局。
2. 在大地图选择己方城池，查看钱粮、人口、武将与兵力，安排内政、外交或军备指令。
3. 为待命武将分配任务，再推进到下个月，查看执行结果与月度变化。
4. 招揽人才、扩充兵力，向相邻城池出征；通过战场操作扩张势力，最终统一天下。

### 战略界面快捷键

以下快捷键在无弹窗、非战斗且未进行月末结算时使用；城池相关操作需先选中城池。

| 按键 | 操作 |
| --- | --- |
| `Tab` | 依次选择己方城池 |
| `1` / `2` / `3` | 打开内政 / 外交 / 军备指令 |
| `4`、`H` 或 `F1` | 查看所选城池与武将详情 |
| `E` | 推进月份 |
| `S` | 切换道路显示 |
| `L` | 查看全部消息 |
| `F5` | 快速保存至手动档位 1 |
| `F9` | 确认后读取手动档位 1 |
| `Esc` | 关闭弹窗、收起菜单或返回上一级 |

## 本地运行

建议使用 Node.js 22 LTS 和 npm，并提前配置 GitHub SSH 访问。

```sh
git clone git@github.com:zhangtao19940520/sanguo.git
cd sanguo
npm ci
npm run dev
```

打开终端显示的地址，默认是 `http://localhost:5173`。首次进入会准备头像、地图、音乐等资源，后续启动会检查并复用浏览器缓存。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 执行 TypeScript 检查并构建到 `dist/` |
| `npm run preview` | 预览构建结果，默认地址为 `http://localhost:4173` |
| `npm test` | 运行源码中的 Vitest 回归测试 |

生产构建预览：

```sh
npm run build
npm run preview
```

部署时将 `dist/` 的内容放到静态站点根目录，使用 HTTPS，以便浏览器资源缓存与 Service Worker 正常工作；本地开发可使用 localhost。请通过 HTTP 服务访问，不要直接双击打开 `index.html`。

## 游戏与存档

- 每月自动存档，另有 3 个手动档位；可从主菜单「重返沙场」恢复自动存档。
- 存档保存在当前浏览器、当前站点的 `localStorage` 中，不会自动同步到其他设备。
- 可通过游戏界面导出和导入 JSON 存档；当前支持完整的 v2 非战斗存档，导入文件上限为 5 MB。
- 清理站点数据或更换访问地址前，请先导出存档。资源缓存用于加速素材加载，不代表完整离线运行支持。

## 目录说明

```text
.github/screenshots/   README 使用的 9 张系统截图
build/                 Vite 必需的资源清单生成插件
public/                运行时静态资源与资源缓存 worker
src/
  main.tsx             应用入口
  startup/             启动界面与资源检查、下载、缓存
  baye/                当前游戏界面、规则、战斗与存档
  baye/assets/         代码直接引用的地图等素材
  data/                游戏配置与已生成的运行数据
  engine/              其他保留的规则与战斗实现
  ui/                  其他保留的界面组件
index.html             HTML 入口
vite.config.ts         开发、构建与测试配置
tsconfig.json          TypeScript 配置
```

运行使用的生成数据 `src/data/generated/baye.ts` 已随代码保留，安装、启动和构建均无需本地数据生成工具。

## Git 收录范围

根目录 `assets/`、`dist/`、`docs/`、`scripts/`、`outputs/`、`tests/` 和 `test/` 不纳入版本控制；依赖目录、构建缓存、浏览器配置和本地工具状态也已忽略。忽略规则不会删除本地文件。

`public/` 和 `src/baye/assets/` 是程序运行必需的素材目录，需要随代码提交。根目录的 `/assets/` 忽略规则不会排除这两个目录。

本地的数据生成、素材导出和模拟脚本依赖未收录的 `scripts/`、`docs/`，因此不列入仓库的 npm 命令。相应的 `src/data/baye/dataSources.test.ts` 仅在原始工作目录保留，不随仓库提交；其余源码回归测试可在克隆后运行。`src/data/baye/README.md` 中的生成流程属于完整本地工作目录的维护说明。

## 许可证与素材说明

项目代码采用 [MIT License](LICENSE)。第三方数据与素材的授权需单独确认。

项目包含原游戏相关数据、头像、音效及衍生素材，各资源的使用限制不因进入本仓库而改变。部分战斗素材的现有约定见 `public/battle/README.md`，其中注明仅限个人学习或小范围分享，不得公开再分发；公开发布或商用前需处理相应授权。
