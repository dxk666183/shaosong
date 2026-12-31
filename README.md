# 绍宋 · 朕的建炎

第一人称文字叙事策略游戏。玩家扮演赵玖，从建炎元年应天府即位开始，经历建炎三年的河南危局、尧山与北伐，走完建炎十年明道宫正文，并继续到建炎三十六年的后日谈。

## 在线游玩

部署 GitHub Pages 后访问：

<https://dxk666183.github.io/shaosong/>

单文件下载：

- [完整单文件 HTML](https://dxk666183.github.io/shaosong/download/shaosong.html)
- [静态网站压缩包](https://dxk666183.github.io/shaosong/download/shaosong-web.zip)

## 本地运行

项目没有构建依赖和后端，直接用 Chrome 或 Edge 打开 index.html 即可。

也可以启动本地服务器：

    python -m http.server 8000

然后访问 http://localhost:8000/ 。

## 内容

- 卷一至卷九，共 87 个场景、241 条剧情跳转
- 北伐长局、三线分流、数值与人物信任系统
- 掷签、战役推演、自动与手动存档、起居注
- 程序合成音乐、环境声与音效
- 桌面端、手机竖屏和横屏适配
- 六个结局，包括建炎三十六年“建炎归政”

## 验证

    node _tools/check.js
    node _tools/mobile-check.mjs
    node _tools/build-release.mjs

_tools/sim.js 是完整自动通关模拟器；在 Windows 下可直接运行。

## 发布

推送到 main 后，GitHub Actions 会生成单文件版和压缩包并部署到 GitHub Pages。首次使用需要在仓库 Settings → Pages → Build and deployment 中把 Source 设为 GitHub Actions。
