# 旅行否姐

> 把日子折成机票，让否姐替你看世界。

一个受《旅行青蛙》启发的**多人联网旅行养成小游戏**：给否姐收拾行囊、送她出发；她会在旅途中寄回明信片和小纪念品。每一张明信片都会自动同步到「旅人广场」，其他玩家可以实时看到并点赞。它可以创建账户和密码，同一个账户在不同设备上登录时会共享同一份旅行数据；也可以通过好友码添加好友，互相拜访对方的小屋。它同时是一个可安装的 **PWA**，装到手机主屏幕后可以像独立 App 一样全屏打开。

游戏使用你提供的 `1798634192713.png` 作为否姐的立绘。整页没有使用前端框架，也没有任何需要下载的第三方依赖，`npm install` 都不需要，装好 Node.js 就能运行。

![小屋首页](docs/screenshots/home.png)

---

## 1. 快速开始

环境要求：**Node.js 18.17 或更高**（不需要数据库，也不需要 `npm install`）。

```bash
cd 旅行否姐
npm start
# 或者：node server.js
```

启动后终端会打印：

```text
🌿 旅行否姐已经准备好出发
➜ 本机访问： http://127.0.0.1:3000
➜ 局域网访问：http://192.168.x.x:3000
```

- 自己玩：打开 <http://127.0.0.1:3000>。
- 和朋友一起玩：让朋友在同一局域网下打开终端里打印的「局域网访问」地址。Windows 第一次启动时可能会弹出防火墙提示，选择允许即可。
- 换端口：`PORT=3100 npm start`（Windows PowerShell：`$env:PORT=3100; npm start`）。
- 不习惯命令行：直接双击目录里的 `start.bat`。

> 直接打开游戏会先以游客身份游玩，游客编号保存在浏览器 `localStorage` 里。点击页面右上角的账户图标可以**创建带密码的账户**或**登录已有账户**：创建账户时会把当前游客进度（三叶草、旅行、手账、明信片等）绑定到新账户；同一个账户在其他手机、电脑或浏览器登录时会共享同一份旅行数据。退出登录后会回到这台设备的游客身份。

存档文件在 `data/store.json`，上传的明信片照片在 `data/uploads/`，都由服务端自动写入。想重新开一局，停止服务后同时删除这两处再启动即可（会重新生成种子广场）。

---

## 手机安装（PWA）

旅行否姐已经做成 **PWA（可安装的网页应用）**。打开页面后，右上角有一个 **「安装 App」** 按钮；它会根据当前使用的设备，给出对应的安装引导。

![安装成 App](docs/screenshots/install.png)

### 在 Android 上安装

1. 用 Chrome 打开游戏地址（必须是 **HTTPS**，或电脑本机的 `localhost`）。
2. 点击页面右上角的「安装 App」，再点「立即安装」；也可以从 Chrome 菜单里选择「安装应用」或「添加到主屏幕」。
3. 主屏幕上会出现否姐的三叶草图标，点击后以独立窗口打开，没有浏览器地址栏。

> **重要：** Android 浏览器只在 HTTPS 或 `localhost` 下开放真正的「安装应用」。用 `http://192.168.x.x:3000` 这样的局域网地址访问时，通常只能创建普通浏览器快捷方式。页面里的安装引导会检测这一点并给出提示。

### 在 iPhone / iPad 上安装

1. 用 **Safari** 打开游戏地址。如果你是在微信或其他浏览器里点开的，请先点右上角「…」→「在浏览器中打开」。
2. 点底部工具栏的分享按钮，在菜单里找到「添加到主屏幕」。
3. 确认添加。之后从主屏幕图标打开，就会以全屏方式运行。

<img src="docs/screenshots/install-ios.png" alt="iPhone / iPad 安装引导" width="300">

Safari 的「添加到主屏幕」不依赖 Android 那套安装提示，但要让应用稳定更新、离线缓存可用，仍然推荐使用 HTTPS 地址。

### 安装后是什么体验

- 有独立的桌面图标和启动画面；
- 以 `standalone` 模式全屏运行，不再显示浏览器地址栏；
- 长按图标会出现「旅人广场」「旅行手账」「好友」三个快捷入口；
- 已经以 App 模式运行时，页面上的「安装 App」按钮会自动隐藏；
- 想卸载时，像普通 App 一样从桌面移除即可。

### 离线时会发生什么

Service Worker 会缓存页面外壳（HTML、样式、脚本、背景和立绘），所以安装后的 App 在断网时也能打开，并显示一个「现在没有网络」的提示页；收三叶草、旅行结算、旅人广场和点赞仍然需要联网才能与服务器同步。

![离线时的提示页](docs/screenshots/offline.png)

### 得到 HTTPS 地址的几种方式

- 把游戏部署到带 HTTPS 的云平台或自己的服务器（附带的 `Dockerfile` 可以直接使用）；
- 在服务器前面加一层 Caddy / Nginx 反向代理并配置证书；
- 临时测试时，用 Cloudflare Tunnel、ngrok 等工具给本机服务套一层 HTTPS，再把生成的 `https://...` 地址在手机上打开。

用 Docker 在本机或服务器上启动：

```bash
docker build -t travel-foujie .
docker run -d --name travel-foujie -p 3000:3000 -v foujie-data:/app/data travel-foujie
```

容器本身仍然提供 HTTP 的 3000 端口，正式在手机上安装时请在它前面配置 HTTPS。

> 如果你更希望要一个可以直接在 Android 上侧载安装的 `.apk` 文件，可以再把它打包成 WebView / TWA 外壳；当前版本提供的是跨 Android 和 iPhone 都适用的 PWA 方案。

---

## 免费服务器：推荐 Alwaysdata 免费套餐

如果想让不在同一 Wi-Fi 下的朋友也能打开游戏、上传照片并安装 PWA，就需要一个公网地址。我查了目前的免费选项，这个项目最合适的是 [Alwaysdata](https://www.alwaysdata.com/en/offers/) 的 **Free** 套餐。官网当前列出的额度是：

- **1 GB SSD、256 MB 内存、1/4 CPU**，面向个人用途长期免费；
- 支持 **Node.js**，有 SSH/SFTP，可以运行自定义 Node 项目；
- 每个站点自动生成 **Let's Encrypt** 证书，因此天然有 HTTPS，手机可以安装 PWA；

本项目没有第三方依赖，不需要 `npm install`；一个 Node 进程占用的内存不多，256 MB 足够。照片在上传前会被浏览器压到最长边 1600px 的 JPEG；默认图文库上限是 **1000 组**（每组一张照片 + 一段文字），1000 张压缩照片可能占用数百 MB，使用 1 GB 免费空间时要注意余量。如果空间不够，把 `game.photoLimit` 调小或清理 `data/uploads/` 即可。

> 免费套餐、额度和可用性会调整，请以官网和面板为准。下面是我建议的部署路径。

### 部署步骤（Alwaysdata）

1. 在 [Alwaysdata 注册页](https://www.alwaysdata.com/en/register/?p=2012) 注册 Free 套餐，记下登录名；你的站点地址通常是 `https://<登录名>.alwaysdata.net`。
2. 通过 SSH/SFTP 把项目上传到 `/home/<登录名>/foujie/`。至少上传：

   ```text
   server.js  package.json  lib/  data/game-data.json  public/
   ```

   `docs/`、`test/`、`tools/` 可以不上传；`data/store.json` 和 `data/uploads/` 会让站点在第一次运行时自动生成。

   ```bash
   ssh <登录名>@ssh-<登录名>.alwaysdata.net
   # 可以用 scp / SFTP 客户端上传，或者直接 git clone
   ```

3. 进入管理后台 `Web → Sites → Add a site`：
   - 类型选 **Node.js**；
   - 子域名选 `<登录名>.alwaysdata.net`；
   - 工作目录填项目的 `foujie` 目录；
   - 启动命令填 `node server.js`。
4. 平台会通过 `PORT`、`HOST` 环境变量指定监听地址（见 [Alwaysdata 的 Node.js 配置文档](https://help.alwaysdata.com/en/docs/web-hosting/languages/nodejs/configuration/)），`server.js` 已经直接读取这两个变量，不需要改端口。保存后等站点启动。
5. 在该站点的 HTTPS/SSL 设置里确认 Let's Encrypt 证书已签发。然后用手机打开 `https://<登录名>.alwaysdata.net`，点页面右上角的「安装 App」即可安装成独立应用。

> 账户名和密码会通过 HTTP 请求发送到服务器，因此**公网使用账户功能时请务必走 HTTPS**。Alwaysdata 的站点会自动生成证书；本机 `localhost` 或局域网 `http://192.168...` 上的账户密码没有传输加密，只应在可信环境里使用。存档文件里包含密码哈希和会话数据，备份时请按敏感文件保管。

### 为什么不直接推荐 Render 免费服务

Render 的免费 Web Service 很容易部署 Node 项目，但它的免费实例**不能挂载持久磁盘**，还会在一段时间无访问后休眠。这个游戏的玩家存档和上传照片都写在本地文件里（`data/store.json` 与 `data/uploads/`），放在这种临时文件系统上，重新部署或重启就会丢数据。相关说明见 [Render 价格页](https://render.com/pricing) 和 [Render 关于持久磁盘的说明](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses)。Render 只适合短期演示；要玩得久，请选择带持久磁盘的方案。

### 备选：Serv00

[Serv00](https://www.serv00.com/) 的免费方案提供 **3 GB SSD、512 MB 内存、SSH、Node.js（可切换 20/22）和免费 Let's Encrypt 证书**，照片多的话空间更宽裕。它更像传统共享主机：通常需要自己登录 SSH、用 pm2 管进程并通过面板反向代理域名；注册名额有时会关闭。如果 Alwaysdata 的 1 GB 不够用，可以考虑它。

### 部署相关环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 监听端口；Alwaysdata 等平台会自动注入 |
| `HOST` | `0.0.0.0` | 监听地址；Alwaysdata 会注入具体 IP |
| `DATA_FILE` | `data/store.json` | 存档文件路径，可指向持久磁盘上的其他位置 |
| `UPLOADS_DIR` | `<存档目录>/uploads` | 玩家上传照片的目录，建议与存档放在同一个持久目录 |

> 部署需要你用自己的邮箱注册账号，所以我不能直接替你完成注册和上传。按上面步骤通常几分钟就能完成；如果启动时报端口、权限或命令错误，把面板信息发我，我可以继续帮你排查。

---

## 2. 怎么玩

### ⓪ 创建账户，多设备共享同一趟旅行

- 点击页面右上角的账户图标（桌面显示「登录」）可以打开账户面板，切换「登录」或「创建账户」。
- 账户名需要 **2～20 位中文、字母、数字或下划线**，密码需要 **6～72 位**。账户名同时会成为你在广场和照片上的署名。
- 在当前游客进度下创建账户时，这个浏览器里的三叶草、进行中的旅行、手账、明信片、纪念品等会**绑定到新账户**，不会丢进度。
- 同一个账户在另一台设备（手机、电脑、另一个浏览器）登录后，会拿到同一份三叶草、旅行、手账和广场身份；服务器通过账户绑定的玩家编号，而不是游客的浏览器编号来识别你。
- 好友码和好友关系也绑定在这个玩家上；游客身份创建账户后，已经加过的好友和好友码都会保留。
- 登录状态保存在 HttpOnly Cookie 里，默认 30 天有效。退出登录后会回到这台设备的游客身份：新注册的浏览器会得到一个新的游客身份，账户里的数据仍然保留，下次登录继续。
- 密码在服务端只保存加盐的 **scrypt 哈希**，不会以明文写入浏览器或存档文件。当前版本没有绑定邮箱、找回密码或修改密码功能，请记好账户名和密码。

| 创建账户 | 登录后的账户面板 |
| --- | --- |
| ![创建账户](docs/screenshots/account.png) | ![登录后的账户面板](docs/screenshots/account-signed-in.png) |

### ① 收三叶草

窗台上的三叶草田是旅费来源：

- 每 **9 秒**长一株，最多存 **12 株**；长满后停止生长。
- 点击「收获」把所有成熟的三叶草收进口袋。
- 生长按**服务器时间**计算，所以关掉页面、甚至重启服务，等待时间都不会丢。

### 小屋地址

- 默认小屋在 **新疆**（乌鲁木齐附近：43.8256, 87.6168），可在首页左上角的「小屋在新疆」按钮里手动修改。
- 可以改地址名称、纬度、经度；这是**每个玩家自己的小屋地址**，只影响明信片上的路线名称和路线距离。
- 旅行时长仍然是半小时到一天随机，不受小屋地址、目的地远近影响。
- 已经寄回的旧明信片会保留当时的小屋标注，不会跟着地址一起变。升级前从旧默认「成都」出发的明信片会继续显示成都。

![小屋地址设置](docs/screenshots/home-settings.png)

### ② 收拾行囊

| 干粮 | 价格 |
| --- | ---: |
| 🍙 海苔饭团 | 2 株 |
| 🥪 田园三明治 | 4 株 |
| 🥞 蜂蜜松饼 | 8 株 |

干粮必选一份，但它只作为这趟旅行的旅费，不再影响旅行时间。还可以再带一件护身符（可选）：

| 护身符 | 价格 | 幸运加成 |
| --- | ---: | ---: |
| 🍀 四叶草护身符 | 3 株 | +12 |
| 🔔 铜铃 | 4 株 | +22 |
| 🏮 小纸灯 | 6 株 | +36 |

护身符会把「寻常风景 / 稀有小径 / 梦境尽头」的概率权重向稀有和梦境倾斜。目的地会在出发时随机决定，但**在回家之前一直保密**。

![收拾行囊](docs/screenshots/pack.png)

### 旅行时间：半小时到一天随机

- 每次出发，目的地会随机抽取（护身符仍会影响稀有度概率）；
- 旅行时长在 **30 分钟到 1 天（1800～86400 秒）** 之间随机，和目的地远近、干粮无关；
- 目的地距离仍然会显示在明信片上，但只作为路线信息；
- 倒计时到点后自动结算，页面关闭或服务器重启都不会吞掉行程。

时长区间由 `data/game-data.json` 的 `travel.durationMinSeconds` 和 `travel.durationMaxSeconds` 控制。

### ③ 等否姐回家

- 页面顶部倒计时、进度条会实时更新，路上还会显示这趟的大致路程；**关掉页面或服务器重启后行程依然继续**。
- 到点后，服务器自动结算：生成一张明信片、一件目的地纪念品、一些三叶草奖励。
- 如果页面开着，会立刻弹出「从 XX 寄回一张明信片」；如果页面关着，下次打开也会补上弹窗。

### ④ 翻手账

- **明信片墙**：收好每次旅行寄回的明信片。
- 明信片上会标注这趟的路线和距离（例如「新疆 → 威尼斯 · 约 5732 km」）；用了旅人上传的图文时，图片和对应文字会一起出现，并标注照片主人。
- **目的地图鉴**：10 个目的地，去过的会显示完整插画、到访次数；没去过的还是一块「未抵达的远方」。
- **纪念品架**：每去一次，对应纪念品数量 +1。
- 页面右上角统计出发次数、目的地数量、明信片数量和纪念品数量。

### ⑤ 逛旅人广场

- 所有玩家的明信片都会自动出现在广场，按时间新到旧排列成手账墙。
- **广场是按需加载的**：首页不显示广场预览，也不在启动时请求广场数据；只有真的点进「广场」标签，才会加载明信片墙。不在广场时如果有新明信片，导航上的「广场」旁边会亮一个红点作为提醒，但内容要等你点进去才看得到。
- 顶部的「在线 N」和「此刻 N 位旅人同游」是**当前真实在线的独立玩家数**。
- 有新明信片、有人点赞时，页面**不刷新**就会更新——这是通过 SSE 服务器推送实现的。
- 第一次启动时，服务端会放入 10 张来自虚构旅人的种子明信片，让广场一开始就不冷清；之后新增的明信片都来自真实玩家。

![旅人广场](docs/screenshots/plaza.png)

### ⑥ 房间左下角上传图文，每趟随机抽明信片

- 照片上传入口在**房间左下角**，不在行囊里。点「上传照片」，选一张图，再写一段这张明信片的文字，一起存进图文库。
- 每趟旅行，服务器会从图文库里**随机抽一组图片和文字**作为明信片；图片和文字在入库时就是一对，所以会互相对应。行囊里不再手动选照片。
- 图文库为空时，明信片暂时使用目的地插画和目的地文案；一旦库里有图文，就优先从库中随机抽取。
- 上传免费；支持 JPG / PNG / WebP，浏览器会先压到最长边 1600px 的 JPEG，并检查图片文件头与大小。每段文字最多 300 字。
- 图文库最多保留 **1000 组**（可在 `game.photoLimit` 修改）。明信片会出现在手账、归来弹窗、首页「最近明信片」和旅人广场，照片旁边会标注上传者。

![上传明信片图文](docs/screenshots/photo-upload.png)

### ⑦ 好友码与互访小屋

- 顶部导航和手机底部导航新增了「好友」页。每位旅人（包括游客）都会自动获得一个 **6 位好友码**，例如 `ABC-DEF`；为了避免看错，码里不会使用 `0/O` 和 `1/I`。
- 把自己的好友码发给朋友，或者输入朋友的好友码，就会**立即建立双向好友关系**，不需要对方确认。添加成功后，好友列表会立刻更新；如果对方在线，对方页面会收到提示并在「好友」导航上出现小红点。
- 好友列表会显示对方是否在线、否姐是在家还是正在旅行（带倒计时）、出发次数、明信片数和窗台三叶草数；列表和访问页都有刷新按钮。
- 点击「拜访小屋」可以进入对方的小屋：看到对方的否姐、在家/旅行状态、窗台三叶草田、出发次数/明信片/去过的远方/纪念品数量，以及最近一张明信片。拜访是**只读参观**，不会消耗三叶草，也不能替对方收菜。
- 好友码和好友关系保存在玩家记录里，创建账户或登录不会改变它们；因为游客身份换浏览器可能丢失，建议先创建账户再分享好友码。好友码相当于半公开的邀请码，只发给信任的人。

| 好友小屋 | 拜访好友的小屋 |
| --- | --- |
| ![好友小屋](docs/screenshots/friends.png) | ![拜访好友的小屋](docs/screenshots/friend-visit.png) |

---

## 3. 界面速览

| 明信片归来 | 旅行手账 |
| --- | --- |
| ![归来弹窗](docs/screenshots/return.png) | ![旅行手账](docs/screenshots/journal.png) |

| 手机小屋 |
| --- |
| <img src="docs/screenshots/mobile-home.png" alt="手机小屋" width="320"> |

| 登录后的首页 | 手机上的账户面板 |
| --- | --- |
| ![登录后的首页](docs/screenshots/account-home.png) | <img src="docs/screenshots/account-mobile.png" alt="手机上的账户面板" width="300"> |

| 手机上的好友小屋 |
| --- |
| <img src="docs/screenshots/friends-mobile.png" alt="手机上的好友小屋" width="320"> |

---

## 4. 项目结构

```text
旅行否姐/
├─ server.js                  Node.js HTTP 服务：静态文件、REST API、账户登录、SSE、定时结算、存档
├─ Dockerfile / .dockerignore 部署到支持 HTTPS 的服务器时使用
├─ lib/
│  ├─ game.js                 纯游戏规则：三叶草田、随机旅行、出发、结算、图文库、广场、账户与会话
│  ├─ photos.js               照片上传校验：JPG/PNG/WebP 文件头、大小与格式一致性
│  └─ auth.js                 账户密码：用户名校验、scrypt 哈希、Cookie 会话令牌
├─ data/
│  ├─ game-data.json          可调配置：小屋位置、随机时长区间、干粮、护身符、目的地经纬度、文案
│  ├─ store.json              运行时存档（首次启动自动生成，已被 .gitignore 忽略）
│  └─ uploads/                玩家上传的明信片照片（运行时生成，已忽略）
├─ public/
│  ├─ index.html              页面骨架、图标库、四个 <dialog> 弹窗、加载首屏
│  ├─ manifest.webmanifest    PWA 清单：应用名、图标、全屏模式、快捷入口、安装截图
│  ├─ sw.js                   Service Worker：预缓存离线外壳 + 静态资源后台更新
│  ├─ css/style.css           全部视觉：纸张质感、小屋、卡片、响应式、动画
│  ├─ js/
│  │  ├─ app.js               浏览器端状态、渲染、交互、账户面板、好友码/拜访、SSE、懒加载广场、照片、弹窗、音效
│  │  └─ scenes.js            10 张程序化生成的 SVG 明信片插画
│  └─ assets/
│     ├─ 1798634192713.png    游戏实际使用的透明底立绘（由用户提供的原图处理而来）
│     ├─ room.svg             小屋背景（拱形窗、窗帘、三叶草窗台）
│     ├─ paper.svg            纸张颗粒纹理
│     ├─ favicon.svg          站点图标
│     ├─ character-source.webp 原始立绘备份
│     ├─ icons/               PWA 图标（192 / 512 / maskable）、Apple touch icon、favicon PNG
│     └─ screenshots/         安装界面用到的应用截图
├─ docs/screenshots/          README 配图和安装界面截图（不参与服务端运行）
├─ test/
│  ├─ game.test.js            规则层单元测试（含账户绑定、命名、好友码）
│  ├─ server.test.js          HTTP / SSE / 重启恢复 / 注册登录 / 好友互访集成测试
│  └─ pwa.test.js             Manifest、图标尺寸、Service Worker 预缓存测试
├─ tools/
│  ├─ prepare_art.py          立绘格式修正 + 去白底脚本
│  └─ make_icons.py           从 1024px 画布生成 PWA / iOS 主屏幕图标
├─ start.bat                  Windows 一键启动
├─ package.json
└─ README.md
```

---

## 5. 代码功能解释

### 5.1 整体架构

```text
                                      ┌─ HTTP 请求（REST）── 读取/操作游戏状态
浏览器 A ─┐                           │
          ├─ 同一个 Node 服务 ─ server.js ─ GameStore（规则）─ data/store.json
浏览器 B ─┘                           │
                                      └─ SSE 长连接 ── 实时推送：在线人数、新明信片、点赞、归来
```

- **浏览器只负责显示和发请求**，没有决定目的地、奖励、点赞数的权力。所有会影响存档的数值都由服务端 `lib/game.js` 计算。
- **每个玩家有一个匿名 ID**。同一 ID 的多个标签页共享一份存档，但在线人数只算一位旅人（`clients` Map 中同一 ID 对应多个连接）。
- **服务器状态常驻内存，并异步落盘**。每 1 秒跑一次 `processDueTrips()`，让到点的行程自动结算，即使所有人都不在线也会继续旅行。

### 5.2 服务端规则层：`lib/game.js`

`GameStore` 不接触 HTTP、文件或定时器，只处理“游戏规则”，因此可以单独做单元测试。

#### 三叶草田

```js
const elapsed = now - player.garden.lastGrowAt;
const grown = Math.min(capacity - ready, Math.floor(elapsed / regenMs));
ready += grown;
lastGrowAt += grown * regenMs;
```

- 按经过的时间一次性补算，而不是靠 `setInterval` 一株一株加，所以关页面、服务器休眠、重启都能正确补上。
- 未满时保留 `elapsed % regenMs` 的余数；长满时把 `lastGrowAt` 重置为当前时间，停止计时；收获时从当前时间重新开始计时。
- 快照中只返回 `ready / capacity / regenMs / lastGrowAt`，前端据此推算“下一株还有几秒”。

#### 目的地抽取

稀有度权重以 `data/game-data.json` 里的基础权重为起点（寻常 70、稀有 25、梦境 5）。护身符的 `rarityBonus` 会这样改写权重：

```text
寻常 = max(4, 70 - bonus)
稀有 = 25 + 0.55 × bonus
梦境 = 5 + 0.45 × bonus
```

例如小纸灯（+36）：寻常 34、稀有 44.8、梦境 21.2。先按权重抽稀有度，再在该稀有度的目的地里等概率抽一个。这保证护身符是“把权重往稀有方向推”，而不是简单的固定概率。

#### 随机旅行时间

`randomTripDurationSeconds(config, random)` 在 `travel.durationMinSeconds` 到 `travel.durationMaxSeconds` 之间等概率抽一个整数秒数，默认是 1800～86400 秒（30 分钟到 1 天）。它和目的地距离、干粮都没有关系。

`destinationDistanceKm()` 仍然用 Haversine 公式算球面距离，但只用于明信片上的路线展示。它优先使用玩家自己的小屋地址，其次才是 `travel.home` 默认值。旧存档里缺少 `durationSec` 的行程会回退到 `(returnAt - startedAt) / 1000`，缺少距离时用实际球面距离补上，所以旧行程不会卡住。

#### 小屋地址

- `travel.home` 是默认小屋地址，当前是新疆（乌鲁木齐附近的经纬度）；每个玩家的 `player.home` 保存自己的手动地址。
- `updateHome(id, { name, latitude, longitude })` 校验名称长度和经纬度范围后保存；`publicHome()` 会把当前地址和 `isDefault` 发给页面。
- 出发时把当前小屋名称写进 `trip.homeName`，结算时写进明信片和广场明信片的 `homeName`，路线距离也按这间小屋计算。之后玩家再改地址，旧明信片仍显示它原来的出发地。
- 升级前没有 `homeName` 的旧行程/旧明信片读取时会补成旧默认「成都」，所以历史路线不会突然变成新疆。

#### 出发

`startTrip()` 依次校验：是否已有行程 → 干粮是否存在 → 护身符是否存在 → 三叶草是否够。通过后扣除旅费、把 `stats.trips` +1，随机抽目的地、目的地文案，以及从已完成配文的图文库中随机抽一组照片和文字，随后写入：

```js
trip = {
  id, foodId, charmId, destinationId, messageIndex,
  photoId, startedAt, returnAt, durationSec, distanceKm, homeName, rewardClovers
}
```

返回给浏览器的 `publicPlayer()` 会把 `trip` 重新包装成 `publicTrip()`，**去掉 `destinationId`、`messageIndex`、`photoId`、`rewardClovers`**，只保留食物、时长、路程和倒计时；玩家自己的 `home` 地址则单独放在快照里。这样打开开发者工具也看不到目的地，明信片才有惊喜。

#### 归来结算

`finishDueTrips(now)` 遍历所有玩家，对所有 `trip.returnAt <= now` 的行程：

1. 根据出发时抽好的目的地生成明信片；如果行程抽到了图文，就把照片 URL、对应的配文和上传者一起写进明信片；没有图文时回退到目的地文案；
2. 更新目的地图鉴（`albums`）、纪念品数量（`souvenirs`）、奖励三叶草；
3. 把明信片插到玩家 `postcards` 最前面，并限制长度，避免存档无限膨胀；
4. 生成一条广场明信片（`isNpc:false`，同样带照片和距离信息），插到 `wall` 最前面，限制到 60 条；
5. 清空 `trip`，返回 `{ player, card, post }` 给服务端推送。

`server.js` 的启动定时器、玩家打开页面、玩家离线期间服务器 tick、服务器重启后第一次 tick，都会调用同一个 `finishDueTrips()`，所以不会出现“离线回来行程没结算”或“重复结算两次”。

#### 广场和隐私

- 服务端内部用 `likedBy` 数组记录谁点过赞，防止同一个人重复计数。
- 对外快照用 `publicWallPost()` 把 `likedBy` 替换成当前查看者自己的 `liked: boolean`，同时**去掉 `playerId`**、增加 `mine: boolean`。这样既不会把其他玩家的点赞名单发给浏览器，也不会公开可供冒用的内部玩家编号；单元测试和集成测试里都专门断言了这一点。
- 点赞接口是切换式：点一次赞、再点一次取消。
- `snapshot()` 不再返回 `wall` 和整份图文库，只返回玩家与 `photosCount`（图文库数量）；明信片抽取完全在服务端进行。广场由 `publicWall(viewerId)` 在玩家点进广场时通过 `/api/wall` 单独给出。
- 图文库在 `GameStore.photos` 里，保存 `{ id, url, ownerId, ownerName, caption, createdAt }`；对外只暴露 `id/url/ownerName/caption/createdAt`，不泄露上传者的玩家编号。随机抽明信片时只从 `caption` 非空的条目里选，图片和文字始终成对出现。

#### 账户与会话

- 玩家记录多了一个可选的 `accountId`。账户在 `GameStore.accounts` 里保存 `{ id, username, usernameKey, passwordHash, passwordSalt, playerId, createdAt }`；`usernameKey` 是去掉首尾空格、做 NFKC 规范化并转小写后的唯一键，因此 `Alice` 和 `alice` 视为同一个账户名。
- 注册时 `createAccount()` 会在同一个调用里检查账户名唯一、检查游客没有被绑定过，然后把游客玩家记录绑定到新账户。`renamePlayer()` 同时更新玩家名、广场上该作者的 `author`、照片的 `ownerName`，以及仍在使用这些照片的明信片/广场明信片上的 `photo.by`，所以当前游客的三叶草、行程、手账、历史明信片和广场身份可以一起带进账户。
- 登录通过 `ensureAccountPlayer()` 取得账户绑定的玩家；万一旧存档里的玩家指针丢了，会新建一个玩家并重新绑定。
- 会话不保存明文令牌：服务端把 `sha256(token)` 作为 `GameStore.sessions` 的 key，值为 `{ accountId, createdAt, expiresAt }`，默认 30 天过期。过期会话在读取存档和查询时被清理。
- 浏览器只拿到 `publicAccount()` 返回的 `{ id, username, createdAt }`，密码哈希、盐和会话令牌都不会出现在任何接口响应里。

#### 好友码与互访

- 玩家记录带一个 6 位 `friendCode`，字符表排除了容易混淆的 `0/O/1/I`。`friendCodeIndex` 在读取存档时重建；旧存档里缺少好友码的玩家会自动补生成，极少数冲突会重新生成。新建玩家时也会立刻分配。
- 好友关系存成 `friendships`，key 是两个玩家编号按字典序拼成的 `a|b`，所以一段关系只存一份、天然双向。`addFriend()` 校验好友码、不能添加自己、不能重复添加后建立关系；`areFriends()`、`listFriends()` 和 `visitFriend()` 都基于同一张表。
- `publicFriend()` 只返回好友码、名字、在线状态、在家/旅行状态、倒计时、三叶草、窗台、统计数字和好友开始日期，不返回内部玩家编号。`visitFriend()` 额外返回一个受限的行程（仍然不含目的地）和最近一张明信片，供「拜访小屋」页面展示。
- 好友关系、好友码都随 `GameStore.serialize()` 写进 `data/store.json`，所以重启后好友列表和互访关系仍然保留。

### 5.3 服务端网络层：`server.js`

#### 静态文件

`serveStatic()` 从 `public/` 读取文件，使用 `path.resolve` + `path.relative` 防止 `../` 目录穿越；每个响应带 `Content-Security-Policy`、`X-Content-Type-Options: nosniff` 等安全头。CSP 禁止内联脚本、外部资源和 iframe，图片只允许本站与 `data:`。

#### REST 接口

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/api/bootstrap?playerId=...` | 首次加载：返回配置、玩家快照、`account`（已登录时）、图文库数量、在线人数、服务器时间；**不含广场**；顺便结算已到点的行程 |
| GET | `/api/stream?playerId=...` | 建立 SSE 长连接 |
| GET | `/api/health` | 健康检查：在线人数、玩家数、广场条数、照片数、账户数 |
| GET | `/api/wall?playerId=...` | 广场列表（脱敏版，`liked` 按查看者计算）；只在点进广场时调用 |
| GET | `/uploads/<uuid>.<ext>` | 读取上传的明信片照片（扩展名为 jpg / png / webp） |
| POST | `/api/auth/register` | 创建账户并绑定当前游客玩家；成功后下发会话 Cookie |
| POST | `/api/auth/login` | 用账户名和密码登录；成功后下发会话 Cookie |
| POST | `/api/auth/logout` | 删除当前会话并清空 Cookie；不影响同一账户在其他设备上的登录 |
| GET | `/api/friends?playerId=...` | 好友列表和自己/好友的好友码；只在进入「好友」页时加载 |
| POST | `/api/friends/add` | 输入好友码并建立双向好友关系；成功后会向双方推送 `friends:update` |
| GET | `/api/friends/visit?playerId=...&code=...` | 拜访好友小屋；必须先和该好友码对应的人建立好友关系 |
| POST | `/api/garden/collect` | 收获三叶草 |
| POST | `/api/home` | 保存当前玩家自己的小屋地址：`name`、`latitude`、`longitude` |
| POST | `/api/trip/start` | 校验并开始一趟旅行；服务端随机抽目的地、时长和一组图文，客户端不能指定照片 |
| POST | `/api/photos` | 上传一组明信片图文：`dataUrl` + `caption`（最大 6MB 请求体；文件本体最大 4MB；文字最多 300 字） |
| POST | `/api/wall/:postId/like` | 点赞 / 取消点赞 |

普通接口的请求体限制 16KB，照片上传单独放宽到 6MB；JSON 解析失败、参数不合法、业务规则不满足时统一返回 `{ error: { code, message } }`，前端直接把 `message` 显示成提示条。照片会先由 `lib/photos.js` 校验声明格式、文件头、文件大小，文件名由服务器用 UUID 生成后写入 `data/uploads/`，再连同 `caption` 写入图文库；没有配文的旧照片不会参与随机抽取。

所有玩家操作接口和 SSE 都通过 `resolveViewer()` 解析身份：先看请求里的 `foujie_session` Cookie，如果会话有效就使用账户绑定的玩家并**忽略客户端传入的 `playerId`**；没有会话时才接受游客的 `playerId`，并且拒绝操作已经绑定账户的玩家。注册接口只接受未绑定的游客作为绑定来源。

会话 Cookie 是 `HttpOnly; SameSite=Lax; Path=/`，30 天有效；当请求来自 HTTPS（或反向代理带 `X-Forwarded-Proto: https`）时会加 `Secure`。本地 `http://localhost` 开发时不需要 HTTPS，但真正放到公网时应使用 HTTPS，否则账户密码会以明文经过网络传输。

#### 实时推送：SSE

项目用原生 **Server-Sent Events** 而不是 WebSocket：这里只需要服务器单向推消息，SSE 更简单，浏览器原生支持自动重连。

| 事件 | 接收者 | 内容 |
| --- | --- | --- |
| `hello` | 新连接 | `{ online, now, player, photosCount, account }` 完整快照，补上“打开页面”和“SSE 建立”之间的空窗；不含广场 |
| `presence` | 所有人 | `{ online }` 独立在线玩家数 |
| `state` | 同一玩家的所有标签页 | 该玩家最新快照（例如另一个标签页收了菜、出发了或改了小屋地址） |
| `trip:return` | 行程结束的玩家 | 更新后的玩家、明信片、是否新目的地/新纪念品 |
| `wall:new` | 所有人（发布者单独收到自己的版本） | 新到广场的明信片（脱敏版，带 `mine`，不含 `playerId`） |
| `wall:like` | 所有人 | `{ id, likes }` 最新点赞数 |
| `photos:update` | 所有人 | `{ photosCount }` 最新图文库数量；图文内容不会提前发给页面 |
| `friends:update` | 被添加/添加好友的玩家（各自收到不同版本） | `{ reason: "added", byMe, friendName, now }`；`byMe` 区分“我添加了别人”还是“别人添加了我” |

广场数据虽然仍通过 SSE 广播，但客户端只有在 `state.wallLoaded` 为真（即已经点进过广场）时才应用 `wall:new` 和 `wall:like`。在加载广场的瞬间到达的新明信片会先进入前端缓冲，加载完成后合并，避免刚好错过。

服务端每 20 秒写一行 `: keep-alive` 注释保持连接。断线后浏览器 `EventSource` 按 `retry: 2500` 自动重连；重连后的 `hello` 会重新发完整快照，因此不会丢状态。新明信片广播时，发布者本人的连接收到 `mine: true` 的版本，其他连接收到 `mine: false` 的版本，所以只靠 `mine` 就能判断“我的否姐”，无需公开内部玩家编号。

#### 定时器和存档

- `setInterval(processDueTrips, 1000)`：每秒结算到点行程并广播。
- 每次修改后 `scheduleSave()` 做 180ms 防抖，通过「写临时文件 → `renameSync` 覆盖」的方式原子落盘，避免写到一半断电产生半截 JSON。
- 启动时若发现存档损坏，会把原文件改名为 `store.json.corrupt-<时间戳>` 备份，再重新开始，不会卡住服务。
- 进程收到 `SIGINT` / `SIGTERM` 时先保存再退出。

### 5.4 浏览器端：`public/js/app.js`

`app.js` 用 IIFE 包起来，不污染全局；核心是一个 `state` 对象：

```js
state = {
  guestId, playerId, account, auth, config, player, photosCount,
  wall, wallLoaded, wallLoading, wallError, wallBuffer,
  friends, friendsLoaded, friendsLoading, friendsError,
  friendAddCode, friendAddError, friendAddBusy, friendVisit,
  tab, online, connection, serverOffset,
  pack: { foodId, charmId, submitting },
  photoUpload: { dataUrl, preview, caption, busy, error },
  homeForm: { name, latitude, longitude, busy, error },
  lastSeenCardId, ...
}
```

`guestId` 是这台浏览器在游客模式下的编号，始终保存在 `localStorage`；`playerId` 是当前实际使用的玩家编号，登录后会变成账户绑定的玩家。`account` 由 bootstrap / `hello` 下发，普通操作响应不会改动它。

#### 时钟对齐

服务端时间与浏览器时间可能不同。每次收到 `now` 都计算：

```js
state.serverOffset = serverNow - Date.now();
const now = () => Date.now() + state.serverOffset;
```

倒计时、三叶草“下一株”、明信片相对时间都用这个 `now()`，避免本机时钟不准导致倒计时偏差。

#### 渲染方式

- 没有虚拟 DOM。`renderView()` 根据 `state.tab` 直接拼 HTML，设置到 `#view`。
- 所有点击通过 **事件委托** 挂在 `document` 上：先找最近的 `[data-tab]`，再找 `[data-action]`，分发给 `switchTab()` 或 `handleAction()`。这样即使整块 HTML 被重新渲染，也不需要重新绑定一堆监听器。
- 动态的小数字（倒计时、进度条、三叶草、在线人数）不整页重绘，而是由 `updateDynamicUI()` 每 250ms 只修改对应 DOM。

#### 行囊弹窗

- `openPack()` 先 `ensurePackSelection()`：如果上次选的干粮不在了，就选一份买得起的；护身符保持上次选择，但总价算不够时仍显示“还差 N 株”。
- 弹窗内容由 `renderPackModal()` 重新生成，因此切换干粮/护身符后，总价、差额、按钮禁用状态立即更新。
- `startTrip()` 请求期间把 `pack.submitting` 设为 true 并禁用按钮，防止双击重复出发。
- 开始成功后保留上一份干粮作为下次默认，并清空护身符选择；目的地和这趟抽到的明信片图文都不会立刻展示。

#### 小屋地址设置

- 首页左上角有一个「小屋在新疆」按钮（`home-location-chip`），点开后是 `#homeDialog`；游客和登录玩家都可以改自己的小屋地址，互不影响。
- 弹窗填写地址名称、纬度、经度；`saveHomeSettings()` 先校验名称（最多 30 字）和经纬度范围，再调用 `POST /api/home` 保存，更新 `state.player.home` 并关闭弹窗。
- 「填入新疆默认」只把配置里的默认名称和坐标填进表单，仍然要点「保存地址」才会生效。
- `homeOf()` 优先取 `state.player.home`，回退到 `state.config.travel.home`；小屋地址按钮和新明信片的路线都用它。
- 明信片路线优先读取卡片自己的 `card.homeName`，所以改地址只影响之后出发的明信片，旧明信片保持原路线。

#### 房间上传图文与随机明信片

- 上传入口从行囊挪到了首页房间左下角（`hero-photo-button`），点击后打开 `#photoDialog`；行囊弹窗里只剩干粮、护身符和一段图文库说明。
- 用户先在弹窗里选图，再填写 1～300 字的明信片文字；`compressImageFile()` 用 `createImageBitmap`/`Image` 解码，在 canvas 上把最长边缩到 1600px、铺白底并导出 JPEG 0.82，然后连同 `caption` 发给 `/api/photos`。
- 服务端校验并保存后，`photos:update` SSE 会把新的图文库数量发给所有在线页面；上传弹窗会关闭并提示上传成功。
- 出发时客户端不再传 `photoId`；`startTrip()` 在服务端从「有配文的图文库」中随机抽一张，并把 `photoId` 锁进行程。到点结算时，优先使用这张照片和它的配文；图文库为空时回退到目的地插画和目的地文案。
- 有照片的明信片由 `postcardHTML()` 用 `<img class="pc-photo">` 替换场景 SVG，并叠加否姐立绘、邮戳、定位标签和「照片 · 上传者」署名。

#### 懒加载广场

- 首页不再渲染任何广场卡片，也不再请求 `/api/wall`；页面打开时只拿到玩家快照和图文库数量。
- `switchTab("plaza")` 会调用 `loadWall()`：先显示「正在打开广场的门…」，请求 `/api/wall?playerId=...`，成功后设置 `wallLoaded = true` 并渲染明信片墙；失败时显示错误和「再试一次」按钮。
- 如果请求过程中有 `wall:new` 到达，`handleWallNew()` 会把它放进 `wallBuffer`，等列表加载完再合并，保证不会刚好漏掉一条。已经加载过之后，新明信片会直接插入当前广场，或者只点亮其他页面的导航红点。
- SSE 重连收到新的 `hello` 时，如果广场已经加载过，会静默强制刷新一次 `/api/wall`，弥补断线期间可能错过的内容。

#### 账户界面与多标签页

- 账户弹窗里有「登录 / 创建账户」两个页签；创建账户需要账户名、密码和确认密码，登录只需要账户名和密码。登录/注册成功后，前端把成功提示写进 `sessionStorage`，通知 `BroadcastChannel("foujie-auth")`，然后**整页刷新**。刷新时浏览器带上 HttpOnly Cookie，bootstrap 会自动返回账户绑定的玩家，因此所有界面、已读标记和 SSE 连接都统一从同一个身份重新开始。
- 注册成功后，前端会立刻把 `localStorage` 里的游客编号换成全新的 UUID。这样以后退出登录时不会误用已经被账户绑定的旧游客编号；账户里的进度保留在服务器上。
- 其他打开着同一地址的标签页收到 `BroadcastChannel` 的 `auth-changed` 消息后也会刷新，避免一个标签页登录、另一个标签页还以为自己是游客。
- 登录/退出后不把账户令牌放进 localStorage；浏览器只用 HttpOnly Cookie。用户点击账户按钮时，已登录状态会展示账户名、创建日期、当前旅人、三叶草和明信片数量，并提供「退出登录」。

#### 好友页与互访

- 导航新增 `friends` 标签（`#friends`）。好友列表和广场一样是按需加载：进入好友页才请求 `/api/friends`，失败时显示「再试一次」。进入好友页会清掉「好友」导航上的红点。
- 「我的好友码」来自 `state.player.friendCode`，显示时在中间加连字符；复制优先用 `navigator.clipboard`，在 HTTP 或权限受限时退回 `execCommand("copy")`，失败则把码显示在提示条里让用户手动复制。
- 添加好友的输入框会去掉空格、连字符并转大写；好友码格式不合规时直接在表单内显示错误。添加成功后用响应里的 `friends` 更新列表，并显示成功提示。
- 点击「拜访小屋」会进入 `renderFriendVisit()`：页面复用首页的小屋场景、窗台和最近明信片版式，但数据全部来自 `/api/friends/visit`；对方的小屋只展示摘要，没有「收拾行囊」「收获三叶草」这类操作，避免访客改动宿主数据。
- 好友行程的倒计时通过 `[data-friend-trip-countdown]` 在本地每 250ms 刷新；用户可以点「刷新状态」重新拉取对方最新的在家/旅行状态。
- 收到 SSE `friends:update` 时：如果 `byMe` 为 false，提示“XXX 添加你为好友”并在不在好友页时点亮导航红点；只要好友列表已加载（或当前就在好友页）就静默重拉 `/api/friends`。多个标签页共享同一账户，因此被添加通知也会同时到达这些标签页。

#### 预测式三叶草

服务器下发的 `garden` 只是某个时刻的快照。`computeGarden()` 会在浏览器里按同一套公式补算，从而让窗台格子、进度条和按钮在 9 秒到点的那一刻自动变化，而不需要每秒请求服务器。真正的“收获”仍以服务器计算为准。

#### 归来弹窗和“已读”标记

- 每张明信片有唯一 `id`。离开弹窗时，把 `id` 存进 `localStorage` 的 `foujie-last-seen:<玩家编号>`；升级前的旧 `foujie-last-seen-card` 只在当前仍是游客时作为迁移兜底。
- 任何一次玩家快照更新后，`reconcileReturns()` 比较“最新明信片 id”和“已读 id”，不同就弹出归来弹窗。
- 因此同时覆盖：实时 SSE 归来、SSE 断线期间归来、关页面期间归来、服务器重启期间归来。
- 当 SSE 在线但倒计时归零时，前端还会在 0.9 秒后主动请求一次 `/api/bootstrap`，即使 `trip:return` 推送丢了也能补结算。

#### SSE 客户端

```js
const source = new EventSource(`/api/stream?playerId=${playerId}`);
source.addEventListener("hello", ...);
source.addEventListener("presence", ...);
source.addEventListener("state", ...);
source.addEventListener("trip:return", ...);
source.addEventListener("wall:new", ...);
source.addEventListener("wall:like", ...);
source.addEventListener("photos:update", ...);
source.addEventListener("friends:update", ...);
source.onerror = () => setConnection("reconnecting");
```

- `hello` 收到完整快照（含 `account`）后调用 `syncUIAfterServerSnapshot()` 重新同步 UI；已登录时 SSE 和普通请求都用 Cookie 认证。
- `wall:new` 到达时：如果广场已经加载并且在广场页，就插到最前面（带进场动画）；如果还没加载，就只点亮「广场」导航旁的小圆点，等玩家点进去再加载；**不会在首页展示或提示具体内容**。
- 广场卡片上的「我的否姐」只读取服务端下发的 `post.mine`，不再在浏览器里比较玩家编号。
- `photos:update` 到达时只更新 `photosCount`；不会覆盖正在填写的上传弹窗表单。
- `friends:update` 到达时，被添加方会收到提示和好友红点，并刷新好友列表；添加方不弹提示，但所有标签页都会保持好友列表最新。
- 页面回到前台（`visibilitychange`）或网络恢复（`online`）时会静默拉一次快照，避免手机切后台后状态过期。

#### 互动细节

- **点赞**：请求成功后才切换按钮的心形和数字；服务端广播的 `wall:like` 只负责更新数字，所以别人点赞不会误改自己的选中状态。
- **音效**：没有音频文件，`Sound` 用 Web Audio API 合成 5 个很轻的提示音（收获、出发、归来、点赞、上传照片）。右上角的扬声器按钮可关闭，偏好存在 `localStorage`。
- **弹窗**：用原生 `<dialog>`，自带焦点圈定和 Esc 关闭；点击遮罩也能关闭；浏览器支持 `:has()` 时会锁住背景滚动。
- **移动端**：顶部导航变成底部固定栏（四个入口，带好友红点）；顶部导航在 880px 以下只保留图标；行囊、图文上传和归来弹窗变成底部抽屉；手账单列；首页的旅行提示卡片变成单列。

### 5.5 明信片插画：`public/js/scenes.js`

10 个目的地各对应一个手写的 SVG 生成函数（洱海、京都鸟居、九份灯笼、里斯本电车、清迈水灯、北海道雪国列车、威尼斯水巷、圣托里尼蓝顶、冰岛极光、撒哈拉驼队）。每个函数都生成 600×420 的 SVG，加上否姐立绘叠在卡片右下角，就得到了无需图片素材的明信片。

- SVG 里的渐变 id 会带一个递增前缀，避免同页多张明信片互相串色。
- 星星、花瓣等细节用带固定种子的伪随机数生成，刷新后位置稳定。
- 加新目的地时，如果沿用已有 `scene` 值可以直接生效；如果要新的画面类型，就在 `scenes.js` 的 `builders` 里加一个同名函数。

### 5.6 立绘处理：`tools/prepare_art.py`

你提供的 `1798634192713.png` 文件头其实是 WebP（RIFF....WEBP），只是扩展名写成了 `.png`。脚本做了四件事：

1. 读取原始字节并存一份 `public/assets/character-source.webp`；
2. 把原图转成真正的 PNG，并让根目录的 `1798634192713.png` 也变成合法 PNG；
3. 从四条边做泛洪填充识别纯白背景，再把轮廓外侧 4px 内的浅色抗锯齿像素做 color-to-alpha 去白，避免在极光、沙漠等深色明信片上出现一圈白边；
4. 裁掉多余透明边，输出 `public/assets/1798634192713.png`（约 571×753，透明底）。

游戏页面里所有 `<img src="/assets/1798634192713.png">` 使用的就是这个透明底成品。想重新生成可以执行 `python tools/prepare_art.py`（需要 Pillow + numpy；当前机器自带的 Python 环境已包含）。

### 5.7 视觉与响应式：`public/css/style.css`

- 色彩变量集中在 `:root`；主色是深松绿和陶土橙，背景是奶油色纸张 + SVG 噪点纹理。
- 背景 `room.svg` 里画了拱形窗、窗帘、窗台植物和地毯，否姐的透明立绘叠在窗台前；CSS 用 `floaty` 关键帧让她轻轻上下浮动。
- 首页两栏在 980px 以下塌成单栏；手账在 980px 以下把侧栏放到下方；广场卡片 3 列 → 2 列 → 1 列；好友卡片 3 列 → 2 列 → 1 列；880px 以下顶部导航只保留图标；760px 以下底部导航、底部抽屉。
- 有 `prefers-reduced-motion` 规则，系统开启“减少动态效果”时会关闭大部分动画。

### 5.8 安装为 App：PWA 与 Service Worker

#### Manifest：告诉浏览器这是一个 App

`public/manifest.webmanifest` 提供安装所需的信息：

- `display: "standalone"`，安装后没有地址栏；
- `name` / `short_name` / `id` / `start_url` / `scope`；
- 192、512 和 `maskable` 512 三种图标；
- 长按图标时的「旅人广场」「旅行手账」「好友」快捷入口（`shortcuts`，对应 `/#plaza`、`/#journal`、`/#friends`）；
- `screenshots` 用于 Android 更丰富的安装界面；`theme_color` 与 `background_color` 决定状态栏和启动画面的底色。

`index.html` 里还补了 iOS 专用 meta：`apple-mobile-web-app-capable`、`apple-mobile-web-app-title`、`apple-mobile-web-app-status-bar-style`，以及 180×180 的 `apple-touch-icon`。

图标由 `tools/make_icons.py` 从一个 1024px 画布缩小生成：深松绿渐变底 + 奶油色四瓣三叶草 + 金色弯茎；`icon-maskable-512.png` 的花瓣位于 Android 自适应图标的安全区内。

#### Service Worker：让离线外壳可以启动

`public/sw.js` 在安装时预缓存 `APP_SHELL` 列表里的页面外壳：

```text
/、/index.html、style.css、app.js、scenes.js、manifest、
room.svg、paper.svg、favicon、否姐立绘、PWA 图标
```

运行时的策略：

- **导航请求**（打开页面）：先请求网络，成功就顺手更新缓存的 `index.html`；断网或请求失败时返回缓存的 `index.html`，所以离线启动仍能看到小屋和否姐的首屏。
- **静态资源**：先返回缓存，快速显示；同时后台请求网络并用新响应更新缓存（stale-while-revalidate）。
- **`/api/` 与 `/sw.js`**：直接放行，不缓存 API 响应，也不会让 Service Worker 脚本自己卡在旧缓存里。
- 新版本激活时删除名字里不带当前 `CACHE_VERSION` 的旧缓存；修改离线外壳相关文件并希望旧安装立刻更新时，把 `CACHE_VERSION` 递增即可。

如果在浏览器里按 F12 查看，`Application → Service Workers` 可以看到注册状态；`Application → Cache Storage` 里的 `foujie-foujie-shell-v7` 就是预缓存。

#### 安装流程：`app.js` 里怎么判断

- 只在安全上下文（`window.isSecureContext`）且浏览器支持时注册 Service Worker；HTTP 局域网地址不会强行注册。
- 监听 `beforeinstallprompt`：调用 `preventDefault()` 保存事件，给右上角的安装按钮加上 `is-ready` 样式；用户点「立即安装」时再调用 `prompt()`，读取 `userChoice`。
- 监听 `appinstalled`：隐藏安装按钮并提示安装完成。
- `navigator.standalone` / `matchMedia("(display-mode: standalone)")` 为真时，说明已经在 App 模式里，直接隐藏安装按钮（CSS 里也有一条 `@media (display-mode: standalone)` 兜底）。
- 没有安装提示事件时，`renderInstallDialog()` 根据平台显示不同的图文引导：
  - iPhone / iPad：Safari 分享 → 添加到主屏幕；
  - Android + HTTPS：Chrome 菜单 → 安装应用；
  - Android + HTTP 局域网地址：明确告知 Chrome 要求 HTTPS，并给出先用快捷方式 / 部署 HTTPS 的建议；
  - 桌面浏览器：地址栏安装图标或浏览器菜单里的安装项。
- `copyCurrentUrl()` 在安全上下文使用 `navigator.clipboard`，否则退化为临时 `<textarea>` + `execCommand("copy")`，方便把地址发给手机。
- 首次打开或启动失败时，`loadApp()` 根据 `navigator.onLine` 和 `ApiError.code === "NETWORK_ERROR"` 显示“现在没有网络”的提示页；网络恢复（`online` 事件）后可以点「再试一次」重新进入。

#### 需要知道的限制

- PWA 安装依赖安全上下文：**Android 和桌面 Chrome 需要 HTTPS 或 localhost**；局域网 `http://` 只能得到普通快捷方式。这是浏览器规范，不是页面代码能绕过的。
- 离线缓存只覆盖页面外壳，不缓存 `/api/bootstrap` 等数据；所以断网时能看到应用界面和提示，但不能继续旅行或刷广场。这是有意的：如果把旧快照当成真实数据展示，可能会误导玩家。
- `manifest` 里的安装截图不进入 Service Worker 预缓存，它们只在安装界面被系统取用。

---

## 6. 配置与二次开发

主要可调内容都在 `data/game-data.json`：

| 字段 | 说明 |
| --- | --- |
| `game.gardenRegenMs` | 三叶草生长间隔（毫秒），现在是 9000，即 9 秒一株 |
| `game.gardenCapacity` | 三叶草田容量（12） |
| `game.startingClovers` | 新玩家初始三叶草 |
| `game.wallLimit` / `maxPostcards` | 广场保留条数 / 每位玩家保留的明信片数 |
| `game.photoLimit` | 共享图文库最多保存多少组图片+文字（默认 1000） |
| `travel.home` | 默认小屋地址：名称、地区与经纬度（当前新疆，乌鲁木齐附近） |
| `travel.durationMinSeconds` / `durationMaxSeconds` | 单趟旅行时长的随机区间（默认 1800～86400 秒，即 30 分钟到 1 天） |
| `foods[]` | 干粮的 `id`、名称、emoji、价格、描述（只作为旅费） |
| `charms[]` | 护身符价格与 `rarityBonus` |
| `destinations[]` | 目的地名称、地区、`latitude` / `longitude`、稀有度、`scene`、文案、纪念品 |

**换一座城市当小屋**：改 `travel.home.name`、`latitude`、`longitude` 可以换所有新玩家的默认地址。玩家也可以在首页左上角的地址按钮里单独设置自己的小屋；两者的名称和经纬度都会用于明信片路线距离，旅行时长不受影响。

**调整旅行时长**：`travel.durationMinSeconds` 和 `travel.durationMaxSeconds` 控制每次出发的随机范围，当前是 1800～86400 秒。倒计时会自动显示成 `HH:MM:SS`；干粮不再影响时长。

**增加目的地**：在 `destinations` 加一项，必须填经纬度 `latitude` / `longitude`，否则距离会按 0 计算；填一个已有 `scene`（如 `lake`）或到 `scenes.js` 里新增同名插画函数；若有新纪念品，直接写在目的地的 `souvenir` 对象里即可。`lib/game.js` 的种子广场 `NPC_SEEDS` 可以再加几条虚构旅人的开场明信片。

**修改图文库**：`game.photoLimit` 控制共享图文库上限。部署目录里的 `data/uploads/` 是照片文件本体，`data/store.json` 的 `photos` 数组是元数据和配文（`caption`）；想清空图文库需要同时删除这两处（下次启动会自动重建）。

**账户数据**：账户（含密码哈希、盐）、会话和玩家绑定关系都保存在 `data/store.json` 的 `accounts`、`sessions`、`players` 里；所以停止服务并删除 `store.json` 会同时清除所有账户和登录状态。请把存档和备份当作敏感数据保管，不要提交到公开仓库。

---

## 7. 测试

```bash
npm test
```

测试基于 Node 内置的 `node:test`，不依赖外部库。当前共 **26 个测试**，全部通过，覆盖：

- 三叶草按时间生长、离线累计、容量上限、收获清零；
- 出发扣费、目的地保密、重复出发/钱不够/物品不存在等错误；
- 旅行时间在 30 分钟到 1 天之间随机，干粮不再影响时长；目的地距离仍用于路线信息；
- 默认小屋地址是新疆、玩家手动改地址后路线按新地址计算、旧明信片保留成都标注；
- 到点结算：明信片、图鉴、纪念品、三叶草奖励、广场同步；
- 图文库容量、图文配文必填、随机抽取图文后图片与文字一起出现在明信片和广场、上传者署名与对外脱敏；
- 护身符把权重从“寻常”推向“稀有”；
- 点赞切换、按查看者脱敏、广场 60 条上限；
- 存档序列化再读回、重启后离线行程补结算；
- 账户注册/登录/退出、同账户跨设备共享、未登录不能冒用绑定玩家、会话 HTTP-only Cookie 与密码哈希散列；
- 账户注册把游客进度绑定到新账户，账户名同步更新广场和照片署名；
- 好友码自动生成与唯一性、输入好友码建立双向好友、重复添加/自己/错误码/陌生人拜访的拦截；
- 好友列表与拜访摘要不含内部玩家编号，好友关系随存档重启保留，添加好友时向被添加方推送 `friends:update`；
- HTTP 静态文件、健康检查、参数校验、请求体大小限制、非法 JSON；
- SSE 在线人数、`trip:return`、`wall:new`、`wall:like` 实时事件；
- `photos:update` 图文库广播、SSE 握手和 bootstrap 不提前带广场数据；
- 图片 Content-Type 与 PNG 文件头检查。
- PWA 清单字段、图标和安装截图的真实尺寸与可访问性；
- Service Worker 预缓存列表里的资源都存在、`/api/` 不进入缓存、离线外壳与安装事件代码存在。

手动验收时可以关注这些场景：创建账户时是否带上当前游客进度；退出后重新登录，或换一个浏览器登录同一账户，是否恢复同一份三叶草和手账；用自己的好友码和另一个浏览器互加后，好友列表是否实时更新、双方能否各自拜访对方小屋；首页不请求也不展示广场，点进「广场」才加载；在房间左下角上传照片和文字后，出发随机抽到该图文，明信片图和文字对应并出现在手账和广场；在首页左上角把小屋地址从新疆改成其他城市后，新明信片的路线跟着变、旧明信片不变；出发后刷新页面倒计时是否继续；关掉页面等行程结束再回来是否弹出归来弹窗；同时开两个浏览器窗口是否能看到在线人数、广场卡片和点赞数实时变化。

---

## 8. 设计边界与安全说明

这是一个面向朋友、局域网或小范围分享的联网小游戏；它已经带账户密码，但仍不是带邮箱验证、密码找回、审计和完整风控的商业级在线服务。已经做到的防护：

- 目的地、奖励、费用、点赞数全部由服务端计算，客户端无法通过改请求指定目的地；
- 普通请求体 16KB、照片上传 6MB 上限，玩家 ID 白名单式格式校验，路径穿越防护；
- 密码使用 scrypt + 每个账户独立随机盐保存；登录状态是随机会话令牌，服务端只保存令牌的 SHA-256 摘要，Cookie 为 `HttpOnly; SameSite=Lax`，在 HTTPS 下加 `Secure`；
- 已登录请求使用账户绑定玩家并忽略客户端传来的 `playerId`；未登录请求不能操作已绑定账户的玩家；广场对外数据不再暴露内部玩家编号；
- 好友码由加密随机数生成并排除易混字符；好友列表和拜访摘要不返回内部玩家编号；拜访接口会再次检查双方是否好友；
- 照片只接受真正的 JPG / PNG / WebP 文件头，拒绝 SVG 和格式伪装；文件名由服务器生成，客户端无法指定存储路径；
- 不把其他玩家的点赞名单发给浏览器；前端只根据服务端下发的 `mine` 识别自己的明信片；
- CSP 只允许本站脚本/样式/图片，不加载任何外部 CDN；
- 广场和每位玩家的明信片数量都有上限，防止存档无限增长；
- 图文库有 1000 组上限，明信片文字最多 300 字，单张上传文件最大 4MB，浏览器端会先压缩到最长边 1600px；
- 写入存档采用临时文件 + 原子重命名，损坏存档会自动备份。

好友功能的边界：**输入好友码即建立双向好友，没有好友申请、同意或删除/拉黑按钮**；好友码相当于半公开的邀请码，请只发给信任的人。拜访摘要会展示对方的在线状态、否姐状态、三叶草数量、统计数字和最近一张明信片，不会暴露密码、会话或账户内部字段。目前好友码是 6 位，理论上可以被暴力尝试，公网运营时应给添加好友接口加限流。

关于手机安装：PWA 已经就绪，但 Android / 桌面 Chrome 只在 HTTPS 或 `localhost` 下允许真正的安装；局域网 HTTP 地址只能得到普通快捷方式。项目没有内置原生 Android APK 或 iOS 签名包，跨平台使用请走 PWA + HTTPS 的方案。

如果要做成公网产品，下一步应该补上：

1. 账户系统还需要补上邮箱验证、找回/修改密码、登录失败限流、审计日志和可选二次验证；公网必须通过 HTTPS 运行，本机或局域网 HTTP 只适合可信环境；
2. 注册链接和登录凭据不应出现在日志里；生产环境应限制存档文件的访问权限，并定期备份；
3. 玩家上传的照片和配文属于用户生成内容：公网运营需要加图片/文本审核、举报/删除入口、按文件清理策略和存储配额；当前的“自由上传”只适合熟人小圈子；
4. 接口限流（登录、添加好友、上传、点赞、出发）和更完善的防刷；好友功能可补上申请确认、删除/拉黑和举报入口；
5. 数据库替代单文件 JSON，并把定时器/推送拆到可水平扩展的进程（当前是单进程内存状态，适合几十位朋友同时在线，不适合大规模并发）；
6. 更完整的无障碍测试和跨浏览器视觉回归。

---

## 9. 图片来源

- 否姐立绘：由你提供的 `1798634192713.png`（实际为 WebP 编码），经 `tools/prepare_art.py` 转换并去白底后使用。
- 其余场景、背景、图标和纹理均为本项目手写 SVG / CSS / 程序化生成，没有使用外部素材。
