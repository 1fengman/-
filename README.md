# 旅行否姐 · 单机版

一个纯静态、离线可用的旅行养成小游戏：给否姐收拾行囊、送她去远方，等她寄回明信片和纪念品。

这个版本**没有服务器、没有登录、没有广场、没有好友、没有照片上传**。三叶草田、旅行计时、手账和立绘装饰全部在浏览器本地完成，进度保存在当前设备。

## 在线地址

- 入口（选择电脑版 / 手机版）：<https://1fengman.github.io/-/>
- 电脑版：<https://1fengman.github.io/-/desktop/>
- 手机版：<https://1fengman.github.io/-/mobile/>
- Android APK：<https://github.com/1fengman/-/releases/latest/download/travel-foujie-android.apk>
- 源码仓库：<https://github.com/1fengman/->
- 历史安装包：<https://github.com/1fengman/-/releases>

电脑版用 Chrome / Edge 打开后可以安装成桌面 App；手机版用手机浏览器打开后可以添加到主屏幕；Android 手机可以直接下载 APK 安装。**iPhone / iPad 不能安装 APK**，请用 Safari 打开手机版，选择「分享 → 添加到主屏幕」。三个入口玩法相同，进度保存在各自的浏览器或 App 里。

## 截图

| 小屋首页 | 立绘装饰 |
| --- | --- |
| ![小屋首页](docs/screenshots/home.png) | ![立绘装饰](docs/screenshots/decorate.png) |

| 本地设置与改名 | 旅行手账 |
| --- | --- |
| ![本地设置](docs/screenshots/profile.png) | ![旅行手账](docs/screenshots/journal.png) |

| 手机小屋 | 手机立绘装饰 |
| --- | --- |
| <img src="docs/screenshots/mobile-home.png" alt="手机小屋" width="300"> | <img src="docs/screenshots/mobile-decorate.png" alt="手机立绘装饰" width="300"> |

## 保留的玩法

- **窗台三叶草田**：每 9 秒长一株，最多 12 株，关掉页面或断网离开也会按真实时间继续长。手机端从底部「花田」页进入，电脑版仍在首页右侧。
- **收拾行囊**：干粮只作为旅费；护身符仍会把目的地概率推向稀有和梦境。
- **旅行**：目的地随机，时长在 30 分钟到 1 天之间随机；到点自动结算。
- **多图地点**：每个地点有 `images` 数组（当前每地 3 张：原图 + 黄昏/夜晚等变体）；出发时随机抽一张，并锁进这趟行程和明信片。
- **明信片、目的地图鉴、纪念品**：每次旅行生成一张明信片，收进手账；明信片会保存收到时的立绘和装饰快照，之后换装不会改动已经寄回的明信片。
- **本地名字**：可以改“你的称呼”和主角名字，后者会用于小屋、旅行和明信片。
- **小屋地址**：默认新疆，可手动改地址名和经纬度；只影响明信片路线，不影响旅行时长。
- **立绘与装饰**：在「立绘」页的立绘库里切换蓝格衬衫、珊瑚红格、青草绿格和呓语语；选中「呓语语」且没有手动改过名字时，主角名会自动变成呓语语，切回其他立绘会回到否姐。头饰、颈饰、背饰三组目前包括花环、小皇冠、猫耳、贝雷帽、蝴蝶结、小光环、针织围巾、领结、珍珠项链、天使翅膀和小披风。选中装饰后可以用「左右 / 上下 / 大小」滑条微调位置和缩放，装饰会自动保存，也会出现在小屋和新明信片里。
- **PWA**：电脑和手机都可以把应用装到桌面/主屏幕，装好后断网也能打开。
- **Android APK**：提供可直接安装的 APK，安装后和普通 App 一样从桌面打开；APK 与 PWA 存档互相独立。

## 目录

```text
static/                  单机版前端源码
  index.html
  app.js
  engine.js              本地游戏规则
  decorations.js         立绘装饰 SVG
  characters.js          立绘库
  scenes.js              目的地插画
  game-data.js           由 data/game-data.json 生成
  style.css / theme.css
  manifest.webmanifest
  sw.js
  assets/                图标、角色图、立绘变体和截图
build-static.cjs         生成电脑版和手机版
serve-static.cjs         只用于本机预览，不参与部署
dist/                    构建产物（不提交），含 desktop/、mobile/ 和入口 index.html
data/game-data.json      玩法配置源
test/static.test.js      单机规则测试
android/                 Capacitor Android 工程（桌面图标、启动图、签名配置）
assets/                  Android 图标和启动图源文件
capacitor.config.json    Capacitor App 配置
tools/make_android_assets.py  生成 Android 图标和启动图源文件
tools/make_character_variants.py  生成红/绿衬衫立绘变体
tools/prepare_character_skin.py  把原始立绘整理成 569×752 画布
tools/character-sources/  原始立绘素材
.github/workflows/
  deploy-pages.yml       推送到 main 后自动测试、构建并部署在线版
  release.yml            推送 v* 标签后自动打包网页版和 Android APK，并发布 GitHub Release
docs/release-guide.md    以后发新版本的详细步骤
```

根目录的 `server.js`、`lib/`、`public/` 和 `data/store.json` 是旧联网版归档，当前 `npm start` 不会启动它们；旧版说明保存在 [docs/server-version-readme.md](docs/server-version-readme.md)。

## 运行和构建

只构建网页版需要 Node.js 18.17 或更高版本，仍然不需要 `npm install`。如果要同步 Android 工程或在本地构建 APK，需要 Node.js 20 或更高版本，并先运行 `npm ci` 安装 Capacitor 依赖。

```bash
npm ci                   # 安装 Capacitor 依赖（首次或依赖变化时）
npm run build:static     # 生成 dist/desktop、dist/mobile 和 dist/index.html
npm run preview          # 用本机静态预览服务器打开
npm start                # 先构建，再预览
npm run cap:sync         # 构建网页版并同步到 android/ 工程
```

本机预览默认监听 `3000` 端口。也可以直接用浏览器打开 `dist/desktop/index.html` 或 `dist/mobile/index.html`；直接双击文件也能玩，但 PWA 的安装功能需要部署到 HTTPS 静态站点或本机 localhost 后才会开放。

本地构建 Android APK 需要 JDK 21 和 Android SDK（`platforms;android-35`、`build-tools;35.0.0`）。没有签名密钥时可以构建调试包：

```bash
cd android
./gradlew assembleDebug       # Windows: gradlew.bat assembleDebug
```

正式发布包由 GitHub Actions 使用仓库 Secrets 里的固定密钥签名，本机不需要手动签名。签名密钥说明见 [docs/release-guide.md](docs/release-guide.md#android-签名密钥)。

## 部署到纯静态托管

把下面任意一个文件夹里的**全部文件**上传到静态托管即可，不需要 Node 服务：

- `dist/desktop/`：电脑版；
- `dist/mobile/`：手机版；
- 或者上传整个 `dist/`，用首页选择电脑版/手机版。

如果托管在 `https://example.com/foujie/` 这样的子路径，页面、manifest 和 Service Worker 都使用相对路径，可以直接工作。安装了 App 之后，更新静态文件时把新文件覆盖到同一路径；不要更换访问域名，也不要清浏览器站点数据。

### 安装包与在线版

推送到 `main` 后，`.github/workflows/deploy-pages.yml` 会自动构建并更新 GitHub Pages 在线版。

推送 `v*` 标签后，`.github/workflows/release.yml` 会自动构建网页版和 Android APK，并上传到 GitHub Releases：

- `travel-foujie-desktop-v版本号.zip`：电脑版
- `travel-foujie-mobile-v版本号.zip`：手机版
- `travel-foujie-all-v版本号.zip`：双版本合集（含入口页）
- `travel-foujie-android-v版本号.apk`：Android 安装包
- `travel-foujie-android.apk`：固定名称的 Android 安装包，始终指向最新版

最新安装包统一在 <https://github.com/1fengman/-/releases> 查看；Android 固定下载链接是 <https://github.com/1fengman/-/releases/latest/download/travel-foujie-android.apk>。

## 发布新版本

1. 修改代码或 `data/game-data.json`，并在 `package.json` 里把 `version` 提升到新版本（例如 `2.5.0` → `2.6.0`）。
2. 本地运行 `npm test` 和 `npm run build:static` 检查。
3. 提交并推送 `main`：

   ```bash
   git add -A
   git commit -m "release: v2.6.0"
   git push origin main
   ```

4. 创建并推送同名标签，或者直接在 GitHub 的 Releases 页面新建 `v2.6.0` 的 Release：

   ```bash
   git tag v2.6.0
   git push origin v2.6.0
   ```

5. 等 Actions 变成绿色：Pages 在线版已经更新，Releases 页面会出现电脑版、手机版、双版本合集和 Android APK。

标签名必须是 `v` 加 `package.json` 里的版本号，否则发布工作流会报错；版本号也决定 Service Worker 的缓存版本，发版时务必提升。完整步骤见 [docs/release-guide.md](docs/release-guide.md)。

## 本地存档与补丁升级

- 进度保存在浏览器的 `localStorage`，key 固定为 `foujie-single`，存档内部由 `engine.js` 维护结构版本。
- 立绘选择保存在 `characterId`，每个装饰的位置和大小保存在 `decorationTransforms`，主角名字是否手动改过保存在 `petNameCustomized`；旧存档缺少这些字段时会自动补默认值。
- 后续换 HTML/CSS/JS 时，只替换静态文件即可；读取旧存档时会补齐缺失字段，数据格式变更时在 `LocalGame.load()` 里做迁移。固定 key 和版本字段需要保留。
- Service Worker 只缓存页面外壳和资源，不保存进度。`build-static.cjs` 会把 `package.json` 的版本号写进 Service Worker 缓存名，发版时提升版本号即可让浏览器换壳。
- 存档属于**当前浏览器 + 协议 + 域名 + 端口**。换域名、换浏览器、换设备，或者清理站点数据、清空 localStorage 后，进度不会跟过去；电脑版和手机版部署在同一域名、同一浏览器时共用一份存档。
- Android APK 使用独立的 App WebView 存档，和浏览器里的 PWA 存档不互通；同一台手机覆盖安装新版本时，只要仍使用同一个签名密钥，APK 内进度会保留。
- 原联网版的进度保存在 `data/store.json`，不会自动变成单机存档；如果需要迁移，要另外做一次导出/导入。

## 调整内容

### 改玩法配置

改 [data/game-data.json](data/game-data.json) 中的 `foods`、`charms`、`destinations`、`travel` 和 `game`，然后重新运行：

```bash
npm run build:static
```

`static/game-data.js` 是构建时生成的，不要直接手改。增加干粮只加 `id`、`name`、`emoji`、`cost`、`desc` 这些字段；现在干粮只作为旅费，不再有 `speedMultiplier`。

### 加地点、明信片图片和文字

- **地点库**：在 `data/game-data.json` 的 `destinations` 数组加对象，至少包含 `id`、`name`、`region`、`images`、`scene`、`rarity`、`blurb`、`messages`、`souvenir`、`latitude`、`longitude`。
- **多图**：每个地点用 `images` 数组，例如 `["lake", "lake--dusk", "lake--night"]`。每趟出发时 `engine.js` 会从中随机抽一张，作为 `trip.imageId` 锁进这趟行程，结算后写入明信片的 `imageId`。旧的 `scene` 字段保留为兜底。
- **明信片文字**：取自该地点 `messages` 数组里随机的一条；`blurb` 是归来弹窗标题下的说明。
- **加新的图**：在 `static/scenes.js` 的 `builders` 里加一个返回 SVG 的函数，或者复用现有场景加 `--dawn / --dusk / --night / --rain` 变体。然后把新场景 id 写进对应地点的 `images` 数组，重新运行 `npm run build:static`。

一个地点示例：

```json
{
  "id": "new-place",
  "name": "新地点",
  "region": "地区 · 国家",
  "images": ["lake", "lake--dusk", "lake--night"],
  "scene": "lake",
  "rarity": "common",
  "blurb": "归来时标题下面的一句介绍。",
  "messages": ["明信片正文一。", "明信片正文二。"],
  "souvenir": { "id": "new-place-souvenir", "name": "小纪念品", "emoji": "🎁" },
  "latitude": 30.0,
  "longitude": 120.0
}
```

### 加立绘

把透明底 PNG 放进 `static/assets/characters/`，然后在 [static/characters.js](static/characters.js) 的 `CHARACTERS` 数组里加一条 `{ id, name, image, alt, defaultPetName }`，再把图片路径加进 `static/sw.js` 的 `APP_SHELL`，重新运行 `npm run build:static`。`defaultPetName` 是未自定义名字时该立绘自动使用的主角名。`tools/make_character_variants.py` 可以从默认立绘生成不同衬衫颜色的变体；`tools/prepare_character_skin.py` 可以把原始立绘裁到 569×752 的游戏画布。

### 加立绘装饰

立绘装饰的选项和 SVG 都在 [static/decorations.js](static/decorations.js) 的 `SVG_ITEMS` 里。每个分类下的数组项有 `id`、`name`、`emoji` 和一段 SVG；画布固定为 `569 × 752`，坐标和角色图对齐。每个装饰单独保存自己的变形数据，滑条默认范围是左右/上下 `-25% ~ 25%`、大小 `0.5 ~ 1.8` 倍。改完重新构建即可在「立绘」页出现。

### 改名称和小屋

玩家在页面里的「本地设置」可以改你的称呼、主角名字、小屋地址名和经纬度；这些会立即保存在本机。默认小屋地址仍来自 `data/game-data.json` 的 `travel.home`。

## 测试

```bash
npm test
```

目前 10 个 `node:test` 用例覆盖：三叶草时间生长、随机出发与本地时长、到点结算与手账/图鉴/纪念品、每个地点的多图渲染、名字/装饰/小屋设置保存、立绘切换和装饰位置大小保存、装饰图层渲染、呓语语立绘自动改名、明信片立绘快照、旧存档缺字段兼容和自定义小屋路线。

## 纯静态版的限制

- 没有跨设备同步、云备份和好友互访。
- 替换浏览器或清理站点数据后无法恢复，除非另行做导出备份。
- 没有图片上传和共享照片库；明信片使用内置插画和目的地文字。
- 没有账号和密码，名称只在本机生效。
- APK 仅支持 Android；iPhone 继续使用 PWA 添加到主屏幕。

## License

MIT
