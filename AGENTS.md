# Zijie Guo 技术博客

GitHub 默认展示英文 README.md。文章和站点双语规则见下文。

这个仓库是 [技术博客](https://zijieguo2003.github.io/blog/) 的 Hugo 源码。Sites 工作区使用 `D:/Dev/Projects/Sites/zijieguo2003.github.io` 这份检出维护博客。学术主页的 Jekyll 源码位于同级的 `zijieguo2003-homepage`。实质修改后同步更新本文件。

## 构建和发布

- 使用 Hugo Extended 0.146.0 或更新版本。Windows 本机可用 `C:/Users/ZijieGuo/bin/hugo.exe`。
- PaperMod 子模块在 `themes/PaperMod/`。自定义模板放在 `layouts/`，组件样式放在 `assets/css/extended/custom.css`。
- GitHub Pages 以 `/blog/` 作为站点前缀。`master` 的推送通过 `.github/workflows/deploy.yml` 部署。预览和站内链接使用 Hugo 的相对 URL 辅助函数，文章地址不得改动。
- 运行 `hugo --minify` 验证构建。生成目录和 `.hugo_build.lock` 不提交。

## 与个人主页共享外观

- `static/shared/appearance.js` 是两站的配色、默认值、访问偏好与首屏渐变渲染主源，发布路径为 `/blog/shared/appearance.js`。默认冰川钴蓝，另有七款配色。两站在同一域名下沿用 `zijie-profile-*`，可在同一浏览器内保存并互相同步配色、界面语言、动效。同浏览器的独立标签页用 storage 事件更新。
- `static/shared/appearance.css` 统一英文字体、中文字体、代码字体和颜色用途。Anthropic Serif Web Text 与 Anthropic Mono 只读取本机安装字体，中文优先微软雅黑，未安装时使用适合的系统回退。WebGL 不可用时由 CSS 渐变显示首页。
- Hugo 和 Jekyll 各自维护适合内容的版面。博客顶栏和 About 通往个人主页，个人主页顶栏也有博客入口。主页资料在 Jekyll 维护。博客和主页共享语言偏好。
- 共用资源由博客站提供。发布两站改动时先验证博客的资源 URL，再部署主页引用。主页集成位于 `_includes/head/custom.html`、`_includes/scripts.html`、`assets/js/profile-showcase.js` 和 `assets/js/profile-gate.js`。如果共用资源无法加载，个人主页使用内置配色和静态渐变。
- 博客文章专属偏好（代码配色、阅读字体、代码字体、文章宽度）由 `assets/js/blog-appearance.js` 处理。旧存储键和可选方案继续可用。

## 文章

- 内容在 `content/posts/`。英文为默认语言，使用 `*.md`，中文使用同名 `*.zh.md`。含图文章用 `content/posts/<slug>/index.md` 与 `index.zh.md`，配图放在同一目录。原 `/blog/posts/<slug>/` 是英文地址，`/blog/zh/posts/<slug>/` 是中文地址，顶栏通过 Hugo 的翻译关系跳转。两种语言有独立搜索索引。
- 专题配置在 `hugo.toml` 的 `[[params.postTopics]]`。主题名和说明同时填写中英文。列表模板用文章的 `tags`、`categories` 或 `keywords` 匹配专题。当前专题为 Harness工程、后训练、RSI、生活随笔。RSI（递归自我改进）栏目的中英文文章统一使用 `RSI` 标签，两种语言的专题锚点都是 `#topic-rsi`。
- 数学文章设置 `math: true`。KaTeX 支持行内 `$...$` / `\(...\)` 和块级 `$$...$$` / `\[...\]`。保持 Goldmark passthrough 设置。
- 《从第一性原理推导交叉熵》位于 `content/posts/cross-entropy/index.md`，归到后训练专题，结尾链接现有的 OPD 推导。Piccolo 案例引用 arXiv v1，文中构造例子标注为演示。

- 自制说明图优先用英文，正文中的图注和替代文字与页面语言一致。原始论文图表和调试截图按实录引用。

## 头像

头像沿用个人主页的 `/images/site-avatar.png`，由主页仓库发布。博客首页和所有页面的顶栏共同读取 `hugo.toml` 中的同一配置。预览两站时，把主页的公开头像资源放在同源的 `/images/` 下。

- 交叉熵文章的企鹅插图使用该文章目录下的 `penguin-probability.webp`、`penguin-loss-accuracy.webp` 和 `penguin-kl-decomposition-en.webp`，通过 PaperMod 的 figure 短代码提供替代文字和图注。

## 博客打卡

两种语言的博客首页都在 `#blog-activity` 提供最近 365 天的热力图。发文自动按北京时间计算，每日打卡用 `zijie-blog-checkin:YYYY-MM-DD` 保存到访客当前浏览器。打卡可撤销，日期格支持键盘浏览。英文首页按已保存的中文偏好跳转时保留打卡锚点。

## 专题与阅读体验

- 每个专题在 `content/topics/<id>/` 有中英文目录页。模板从 postTopics 匹配文章，readingOrder 按 slug 指定前置阅读，剩余文章按日期倒序补入。同一顺序生成文末导航，companion 可指定跨专题关联文章。旧专题锚点保留在文章总览。首页精选当前为 Piccolo。
- 论文解读标题统一以「论文解读-」和「Paper Review-」开头。参照 `content/posts/piccolo/` 的 paper 元数据和 paper 短代码，依次给出概要、动机、方法、实验、个人理解和开放问题。原图标明出处，辅助插图采用英文眼镜企鹅风格。实质修订时维护 lastmod。
- `assets/js/reader.js` 处理侧栏目录、进度、继续阅读、专注模式、图片画廊和 KaTeX 块公式。双语文章的最高层章节按顺序对应，跨语言切换用 #chapter-N，公式链接为 #eq-N。新增文章时核对两个版本的章节顺序。
- 热力图可导出 JSON，在另一台设备手动合并日期。合并只新增有效日期，重复导入去重。个人打卡与阅读位置保存在浏览器本地。

## 2026-12-13 两站联调

- 顶栏站内菜单在 `hugo.toml` 用 `pageRef` 指向内容页，`layouts/partials/header.html` 通过当前语言的 `site.GetPage` 读取 `.RelPermalink`。避免给已经带子路径的菜单 URL 再加语言前缀。中文文章入口必须为 `/blog/zh/posts/`，归档、标签、搜索、关于同理。
- 博客页面在加载共享脚本前只移除旧的主页解锁会话键 v1 至 v9，保留文章进度、打卡和外观设置。共享脚本不可用时，语言链接仍独立读写 `zijie-profile-language`。只有默认首页会根据旧偏好跳转，保留查询串和锚点，显式文章地址优先。
- 数学文章从 `static/vendor/katex-0.16.11/` 加载 KaTeX。来自 npm 的 `katex@0.16.11`，保留原包 LICENSE.txt、dist 下的 katex.min.css、katex.min.js、contrib/auto-render.min.js 和 fonts 目录。升级时一起更换目录、许可和 `extend_head.html` 版本。先渲染公式再初始化 reader.js，测试两种语言的公式编号、放大、复制和窄屏滚动。
- RSI 已有中英文 Piccolo 论文解读，主页的加密研究简介按语言直达正文。改动文章路径前先检查两站引用。部署后在主页仓库用 `node scripts/check-site.mjs` 做公开验收，默认无需任何凭据。

## 提示词合集

- Harness 工程专题的中英文提示词合集在 `content/posts/prompts/`。两版按相同顺序追加章节。每组的适用场景写在 `prompt` 短代码外，短代码内只放要复制的纯文本。复用 PaperMod 的复制功能，检查手机端换行与复制结果。
