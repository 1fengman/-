# 发布新版本指南

这个项目已经把「电脑版 / 手机版网页（PWA）」和「Android APK」的构建、部署、签名和打包交给 GitHub Actions。以后发新版本，只需要改代码、提高版本号、推送并打标签。

## 发布前检查

只检查网页版时，需要 Node.js 18.17 或更高版本；本地同步 Android 工程或构建 APK 需要 Node.js 20 或更高版本。首次运行先安装依赖：

```bash
npm ci
```

然后运行：

```bash
npm test
npm run build:static
```

两条命令都通过后，浏览器打开 `http://127.0.0.1:3000/` 或执行 `npm run preview` 检查电脑版（`/desktop/`）和手机版（`/mobile/`）的显示。

如果要在本地构建 Android APK，还需要 JDK 21 和 Android SDK（`platforms;android-35`、`build-tools;35.0.0`），然后运行：

```bash
npm run cap:sync
cd android
./gradlew assembleRelease       # Windows: gradlew.bat assembleRelease
```

本地发布构建需要 `android/keystore.properties` 和对应密钥；没有密钥时可以运行 `gradlew assembleDebug` 生成可安装的调试包，但调试包不能用来覆盖以后正式签名的 APK。

## 更新版本号

编辑 `package.json` 的 `version`。推荐使用语义化版本：

- 修 bug：`2.3.0` → `2.3.1`
- 加新功能/新内容：`2.3.0` → `2.4.0`
- 大改版：`2.3.0` → `4.0.0`

版本号不能省略，也不能不升级：构建时会把它写进 Service Worker 缓存版本，Android 也会用它生成 versionName 和 versionCode。不升级的话，已经安装的 App 可能继续显示旧页面。

Android 版本信息自动从 `package.json` 读取，不需要再改 `android/app/build.gradle`：

- `versionName` = `package.json` 的 `version`
- `versionCode` = `major × 10000 + minor × 100 + patch`（例如 `2.3.0` → `20300`）

## 提交并推送

```bash
git add -A
git commit -m "release: v2.4.0"
git push origin main
```

推送 `main` 后，Actions 会自动运行测试、构建电脑版和手机版，并把在线版部署到 GitHub Pages。

## 创建版本标签

### 方法一：命令行（推荐）

标签名必须是 `v` 加 `package.json` 里的版本号，例如版本为 `2.4.0` 时：

```bash
git tag v2.4.0
git push origin v2.4.0
```

### 方法二：GitHub 网页

1. 打开仓库的 **Releases** 页面，点击 **Draft a new release**。
2. 在 **Choose a tag** 里输入 `v2.4.0`，选择 **Create new tag**。
3. 填写标题和更新说明，点击 **Publish release**。

两种方法都会触发 `Build release packages` 工作流：自动运行测试、构建网页版和 Android APK，并上传下面这些文件到对应 Release：

- `travel-foujie-desktop-v2.4.0.zip`：电脑版
- `travel-foujie-mobile-v2.4.0.zip`：手机版（PWA）
- `travel-foujie-all-v2.4.0.zip`：双版本合集（含电脑版/手机版入口页）
- `travel-foujie-android-v2.4.0.apk`：Android 安装包
- `travel-foujie-android.apk`：固定名称的 Android 安装包，永久链接始终指向最新版本

如果标签名和 `package.json` 的版本不一致，工作流会直接失败并提示，避免发错版本。

### 不发布 Release，只临时构建一次

打开 GitHub 的 **Actions** → **Build release packages** → **Run workflow**。它会在不创建 Release 的情况下运行测试、打包网页版和 APK，构建完成后在运行记录的 Artifacts 里下载。这个方式适合发版前预检。

## 发布后确认

1. 打开仓库的 **Actions** 页面，确认 `Deploy to GitHub Pages` 和 `Build release packages` 都是绿色。
2. 打开在线入口确认三个入口都能加载：
   - 入口：<https://1fengman.github.io/-/>
   - 电脑版：<https://1fengman.github.io/-/desktop/>
   - 手机版：<https://1fengman.github.io/-/mobile/>
3. 打开 **Releases** 页面确认压缩包和 APK 已经生成。
4. 用 Android 手机下载下面的固定链接，确认能安装并打开：

   <https://github.com/1fengman/-/releases/latest/download/travel-foujie-android.apk>

## 安装说明

- **Android APK**：在手机浏览器打开上面的固定下载链接，下载完成后点击安装；系统提示时需要允许浏览器或文件管理器「安装未知应用」。以后发新版本时，直接下载新 APK 覆盖安装即可，进度会保留。
- **手机版 PWA**：Android 用 Chrome 打开手机版地址，选择「安装应用」或「添加到主屏幕」；iPhone 用 Safari 打开后选择「分享 → 添加到主屏幕」。
- **电脑版**：用 Chrome 或 Edge 打开电脑版地址，点击地址栏右侧的安装图标，或菜单里的「安装旅行否姐」。
- 在线版和安装版会自动更新，但浏览器和 Service Worker 可能需要刷新或重新打开一次页面才会拿到新版本；APK 需要重新下载安装。

## Android 签名密钥

APK 必须用固定密钥签名，否则新版本无法覆盖安装旧版本。仓库已经在 **Settings → Secrets and variables → Actions** 里配置了下面四个 Secrets：

- `ANDROID_KEYSTORE_BASE64`：`foujie-release.jks` 的 Base64 内容
- `ANDROID_KEYSTORE_PASSWORD`：keystore 密码
- `ANDROID_KEY_ALIAS`：密钥别名（当前是 `foujie`）
- `ANDROID_KEY_PASSWORD`：密钥密码

本机备份位置（这两个路径都被 `.gitignore` 忽略，**不要提交到仓库**）：

- `android/keystore/foujie-release.jks`
- `android/keystore/keystore-password.txt`
- `android/keystore.properties`（本地构建使用，内容与 Secrets 对应）

请把 `android/keystore/` 整个文件夹备份到安全的地方。不要每次发版重新生成密钥，也不要把密钥或密码上传到公开仓库。如果密钥丢失，已安装的旧 APK 将无法被新版本覆盖，只能卸载重装，App 里的本地进度也会一起丢失。

如果以后重建仓库，需要在新仓库重新添加这四个 Secrets。生成 Base64 的命令（在项目根目录的 PowerShell 里执行）：

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("android\keystore\foujie-release.jks"))
```

## 注意事项

- 游戏进度保存在当前浏览器或 App 的 `localStorage`，key 是 `foujie-single`。只要能继续使用同一个网址（或同一个安装 App），换页面内容不会丢进度。
- 电脑版和手机版网页在同一浏览器、同一域名下共用一份存档；不同设备之间不会同步。
- Android APK 使用独立的 App WebView 存档，和浏览器里的 PWA 存档不互通；同一台手机覆盖安装新版本时，只要签名密钥不变，APK 内进度会保留。
- 不要随意修改仓库名或自定义域名。更换站点地址后，浏览器会把它当成新网站，旧进度不会自动跟着走；APK 的固定下载链接也依赖当前仓库名。
- 旧的联网版代码仍在仓库里，但当前 GitHub Pages 部署和 `npm start` 只使用单机版构建。
