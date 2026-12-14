# Xv Yan

个人网站，记录开发、分享作品，也写一点日常。

[xvyan.cn](https://xvyan.cn/) 汇集作品入口、学习笔记、GitHub 星标和个人简介。首页引导读者前往各自的产品站或项目仓库，构建时排除下载目录、安装包、校验文件和 PDF。导航跟随当前阅读区域，旧栏目地址会跳到对应位置。首页与复习页共用深浅色偏好，支持减少动态效果。从项目入口跳转至模板库或 Morrow 官网时，已选主题通过网址片段传递并在目标页移除，仅在当前标签页保留。

[绘图工作台](https://xvyan.cn/frameshelf/) 可在浏览器中选择、拖入和粘贴图片，按分类、收藏或最近浏览筛选，再选取参考图组合提示词。刷新页面会清除本次选图和描述。图片不上传，构建只发布 `frameshelf/` 下的三个前端文件。本机图库管理和生图服务仍由[本机版](https://github.com/fangfar/frameshelf)提供。

## 本地查看

需要 Python 3.10 或更新版本，无需安装第三方包。

```powershell
py build.py
py -m http.server 4173 --bind 127.0.0.1 --directory dist
```

浏览器打开 http://127.0.0.1:4173/ 。停止预览按 Ctrl+C。

## 更新内容

- 首页、作品和关于区域：编辑 `home.html` 中对应文案。
- 收藏：运行 `py sync_stars.py` 从 GitHub 更新 `content/stars.json`，再重新构建。中文简介在 `content/star-intros.json` 中单独维护，每条最多 64 字，不会被同步覆盖。新项目优先使用原仓库的简介、主题或编程语言，分类由 `content/star-topics.json` 管理。按 `/` 搜索，支持多个关键词和分类组合。可设置 `GITHUB_TOKEN` 避免匿名访问限额，获取失败时原快照不变。
- `assets/appearance.css` 和 `assets/theme.js` 管理共用主题。首页布局在 `assets/style.css`，导航、学习进度摘要和星标搜索在 `assets/motion.js`。
- 修改后重新运行 `py build.py`。
- 模拟电子技术、电路分析基础和复变函数与积分变换分别从 `/analog/`、`/circuit/`、`/complex-math/` 访问。三门课共用 `analog/app.js`，目录按 `/` 搜索，输入 `#12` 可定位整门课的第 12 题。电路与复变的简短考点在各自的 `headings.js` 中，按题目 ID 关联。每门课的掌握记录和上次题号保存在当前浏览器。

## 检查

```powershell
py -m unittest discover -s tests -v
node tests/test_motion.cjs
node tests/test_analog.cjs
```

动效逻辑检查使用 Node.js 内置模块，不需要安装 npm 包。装有 Playwright 和 Chrome 时，还可运行 `python -B tests/browser_check.py` 检查不同窗口下的锚点、星标筛选、题目检索、进度恢复、主题切换与工作台的选图、组合、清空和无上传流程。

测试会重新构建，检查导航、片段定位、资源引用、标题与说明、元数据转义和页面内容无需 JavaScript 也能阅读，动效脚本只在首页本地加载。

## 自动部署

推送到 `main` 后，GitHub Actions 使用 Python 3.12 同步公开星标、执行检查并构建，仅将 `dist/` 发布到 GitHub Pages。工作流还会每天运行一次，也可以在 Actions 页面手动运行。同步或检查失败不会部署，原线上页面保留。自动同步更新部署内容，不修改仓库中的快照文件。

自定义域名为 `xvyan.cn`，在仓库 Settings → Pages 管理。仓库中保留 `CNAME`，构建时复制到发布目录。

`content/`、`design/` 与测试文件不作为网页发布。公开仓库本身仍可被浏览，不放私人资料。无账号、评论、统计脚本或第三方字体请求。
