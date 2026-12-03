# 三国霸业

基于 React、TypeScript、Vite 和 Zustand 的三国题材浏览器策略游戏。选择剧本与君主，经营城池、招揽武将、调配军团，通过月度策略与战棋攻防扩张势力。

项目为纯前端应用，无需配置后端或数据库。当前入口为 `src/main.tsx` → `src/startup/Startup.tsx` → `src/baye/App.tsx`。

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

- 支持四个剧本、君主选择、城池内政、武将管理、军团调配和战场操作。
- 存档保存在当前浏览器、当前站点的 `localStorage` 中，不会自动同步到其他设备。
- 可通过游戏界面导出和导入 JSON 存档；当前支持完整的 v2 非战斗存档，导入文件上限为 5 MB。
- 清理站点数据或更换访问地址前，请先导出存档。资源缓存用于加速素材加载，不代表完整离线运行支持。

## 目录说明

```text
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
tests/                 浏览器交互验证页面与辅助代码
index.html             HTML 入口
vite.config.ts         开发、构建与测试配置
tsconfig.json          TypeScript 配置
```

运行使用的生成数据 `src/data/generated/baye.ts` 已随代码保留，安装、启动和构建均无需本地数据生成工具。

## Git 收录范围

根目录 `assets/`、`dist/`、`docs/`、`scripts/`、`outputs/` 不纳入版本控制；依赖目录、构建缓存、浏览器配置和本地工具状态也已忽略。忽略规则不会删除本地文件。

`public/` 和 `src/baye/assets/` 是程序运行必需的素材目录，需要随代码提交。根目录的 `/assets/` 忽略规则不会排除这两个目录。

本地的数据生成、素材导出和模拟脚本依赖未收录的 `scripts/`、`docs/`，因此不列入仓库的 npm 命令。相应的 `src/data/baye/dataSources.test.ts` 仅在原始工作目录保留，不随仓库提交；其余源码回归测试可在克隆后运行。`src/data/baye/README.md` 中的生成流程属于完整本地工作目录的维护说明。

## 素材说明

项目包含原游戏相关数据、头像、音效及衍生素材，各资源的使用限制不因进入本仓库而改变。部分战斗素材的现有约定见 `public/battle/README.md`，其中注明仅限个人学习或小范围分享，不得公开再分发；公开发布或商用前需处理相应授权。
