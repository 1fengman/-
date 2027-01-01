# 发布新版本指南

这个项目已经把「电脑版」和「手机版」的构建、部署和打包交给 GitHub Actions。以后发新版本，只需要改代码、提高版本号、推送并打标签。

## 发布前检查

需要 Node.js 18.17 或更高版本。在自己的电脑上进入项目目录后运行：

```bash
npm test
npm run build:static
```

两条命令都通过后，浏览器打开 `http://127.0.0.1:3000/` 或执行 `npm run preview` 检查电脑版（`/desktop/`）和手机版（`/mobile/`）的显示。

## 更新版本号

编辑 `package.json` 的 `version`。推荐使用语义化版本：

- 修 bug：`2.1.0` → `2.1.1`
- 加新功能/新内容：`2.1.0` → `2.2.0`
- 大改版：`2.1.0` → `3.0.0`

版本号不能省略，也不能不升级：构建时会把它写进 Service Worker 缓存版本，不升级的话，已经安装到手机/电脑上的 App 可能继续显示旧页面。

## 提交并推送

```bash
git add -A
git commit -m "release: v2.2.0"
git push origin main
```

推送 `main` 后，Actions 会自动运行测试、构建电脑版和手机版，并把在线版部署到 GitHub Pages。

## 创建版本标签

### 方法一：命令行（推荐）

标签名必须是 `v` 加 `package.json` 里的版本号，例如版本为 `2.2.0` 时：

```bash
git tag v2.2.0
git push origin v2.2.0
```

### 方法二：GitHub 网页

1. 打开仓库的 **Releases** 页面，点击 **Draft a new release**。
2. 在 **Choose a tag** 里输入 `v2.2.0`，选择 **Create new tag**。
3. 填写标题和更新说明，点击 **Publish release**。

两种方法都会触发发布工作流：自动运行测试、构建双版本，并把下面三个压缩包上传到对应 Release：

- `travel-foujie-desktop-v2.2.0.zip`：电脑版
- `travel-foujie-mobile-v2.2.0.zip`：手机版
- `travel-foujie-all-v2.2.0.zip`：双版本合集（含电脑版/手机版入口页）

如果标签名和 `package.json` 的版本不一致，工作流会直接失败并提示，避免发错版本。

## 发布后确认

1. 打开仓库的 **Actions** 页面，确认 `Deploy to GitHub Pages` 和 `Build release packages` 都是绿色。
2. 打开在线入口确认电脑版和手机版都能加载：
   - 入口：<https://1fengman.github.io/-/>
   - 电脑版：<https://1fengman.github.io/-/desktop/>
   - 手机版：<https://1fengman.github.io/-/mobile/>
3. 打开 **Releases** 页面确认三个安装包已经生成。

## 安装说明

- **电脑版**：用 Chrome 或 Edge 打开电脑版地址，点击地址栏右侧的安装图标，或菜单里的「安装旅行否姐」。
- **手机版**：Android 用 Chrome 打开手机版地址，选择「安装应用」或「添加到主屏幕」；iPhone 用 Safari 打开后选择「分享 → 添加到主屏幕」。
- 在线版和安装版会自动更新，但浏览器和 Service Worker 可能需要刷新或重新打开一次页面才会拿到新版本。

## 注意事项

- 游戏进度保存在当前浏览器的 `localStorage`，key 是 `foujie-single`。只要能继续使用同一个网址（或同一个安装 App），换页面内容不会丢进度。
- 电脑版和手机版在同一浏览器、同一域名下共用一份存档；不同设备之间不会同步。
- 不要随意修改仓库名或自定义域名。更换站点地址后，浏览器会把它当成新网站，旧进度不会自动跟着走。
- 旧的联网版代码仍在仓库里，但当前 GitHub Pages 部署和 `npm start` 只使用单机版构建。
