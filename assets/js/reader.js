(() => {
  "use strict";
  const article = document.querySelector(".post-single");
  const content = article?.querySelector(".post-content");
  if (!content) return;
  const zh = document.documentElement.lang.startsWith("zh");
  const label = (en, cn) => zh ? cn : en;
  const header = document.querySelector(".header");
  const toc = article.querySelector(".toc");
  const languages = document.querySelectorAll("[data-site-language], .post-meta .i18n_list a");
  const headings = [...content.querySelectorAll("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]")];
  const chapters = headings.filter(h => h.tagName === (content.querySelector("h1[id]") ? "H1" : "H2"));
  const links = new Map();
  for (const link of article.querySelectorAll(".toc a")) {
    links.set(decodeURIComponent(link.hash.slice(1)), link);
  }
  const storageKey = "blog-reader:" + location.pathname;
  const toolbar = document.createElement("div");
  toolbar.className = "reading-tools";
  article.querySelector(".post-header").after(toolbar);
  const bar = document.createElement("div");
  bar.className = "reading-progress";
  document.body.append(bar);

  function button(parent, text, action) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.onclick = action;
    parent.append(el);
    return el;
  }
  function jump(el) {
    el.scrollIntoView({ block: "start" });
  }
  const focusMode = button(toolbar, label("Focus mode", "专注阅读"), () => {
    const before = content.getBoundingClientRect().top;
    const enabled = document.body.classList.toggle("reading-focus");
    focusMode.textContent = enabled ? label("Exit focus", "退出专注") : label("Focus mode", "专注阅读");
    focusMode.setAttribute("aria-pressed", String(enabled));
    window.scrollBy(0, content.getBoundingClientRect().top - before);
    update();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !viewer.open && document.body.classList.contains("reading-focus")) focusMode.click();
  });
  const wide = matchMedia("(min-width: 1180px)");
  function placeToc() {
    if (!toc) return;
    article.classList.toggle("with-outline", headings.length >= 3);
    toc.open = wide.matches && headings.length >= 3;
  }
  placeToc();
  wide.addEventListener("change", placeToc);

  let current;
  let pending = false;
  function update() {
    pending = false;
    const top = Math.max(header.offsetHeight + 25, innerWidth <= 720 ? 134 : 102);
    const rect = content.getBoundingClientRect();
    const fraction = (top - rect.top) / Math.max(1, rect.height - innerHeight + top);
    bar.style.transform = "scaleX(" + Math.min(1, Math.max(0, fraction)) + ")";
    const active = headings.findLast(el => el.getBoundingClientRect().top <= top);
    if (active === current) return;
    links.get(current?.id)?.removeAttribute("aria-current");
    current = active;
    const link = links.get(current?.id);
    if (link) {
      link.setAttribute("aria-current", "location");
      if (wide.matches && toc.open) {
        const bounds = link.getBoundingClientRect();
        const panel = toc.getBoundingClientRect();
        if (bounds.top < panel.top || bounds.bottom > panel.bottom) {
          toc.scrollTop += bounds.top - panel.top - panel.height / 3;
        }
      }
    }
    const chapter = chapters.findLastIndex(el => el.getBoundingClientRect().top <= top);
    for (const language of languages) language.hash = chapter < 0 ? "" : "chapter-" + (chapter + 1);
  }
  window.addEventListener("scroll", () => {
    if (!pending) requestAnimationFrame(update);
    pending = true;
  }, { passive: true });
  new ResizeObserver(update).observe(content);
  function savePosition() {
    if (viewer.open || scrollY < 80) return;
    const position = current || content;
    try {
      if (content.getBoundingClientRect().bottom <= innerHeight) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify({
        id: position.id, offset: position.getBoundingClientRect().top - header.offsetHeight
      }));
    } catch { /* Storage is optional. */ }
  }
  window.addEventListener("pagehide", savePosition);
  document.addEventListener("visibilitychange", () => { if (document.hidden) savePosition(); });
  if (!location.hash) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      const target = saved?.id ? headings.find(h => h.id === saved.id) : content;
      if (target && Number.isFinite(saved?.offset)) {
        button(toolbar, label("Resume reading", "继续上次阅读"), event => {
          event.currentTarget.remove();
          window.scrollBy(0, target.getBoundingClientRect().top - header.offsetHeight - saved.offset);
        });
      }
    } catch { /* A missing or stale position can be ignored. */ }
  }

  const viewer = document.createElement("dialog");
  viewer.className = "reader-viewer";
  viewer.setAttribute("aria-label", label("Figure or equation", "查看图片或公式"));
  document.body.append(viewer);
  const controls = document.createElement("div");
  const stage = document.createElement("div");
  stage.className = "reader-stage";
  const caption = document.createElement("p");
  viewer.append(controls, stage, caption);
  const images = [...content.querySelectorAll("img")].filter(img => !img.closest("a,button"));
  let imageIndex = -1;
  let scale = 1;
  function zoom(factor) {
    scale = Math.min(6, Math.max(0.5, scale * factor));
    const item = stage.firstElementChild;
    if (imageIndex < 0) item.style.fontSize = 1.4 * scale + "em";
    else {
      const aspect = item.naturalHeight ? item.naturalWidth / item.naturalHeight : 1;
      item.style.width = Math.min(stage.clientWidth, stage.clientHeight * aspect) * scale + "px";
    }
  }
  function show(source) {
    imageIndex = images.indexOf(source);
    const isImage = imageIndex >= 0;
    const item = source.cloneNode(true);
    item.removeAttribute("tabindex");
    item.removeAttribute("role");
    item.removeAttribute("id");
    item.removeAttribute("title");
    item.removeAttribute("loading");
    item.removeAttribute("style");
    controls.replaceChildren();
    stage.replaceChildren(item);
    caption.textContent = isImage ? source.closest("figure")?.querySelector("figcaption")?.textContent || source.alt : "";
    if (isImage && images.length > 1) {
      button(controls, label("Previous", "上一张"), () => move(-1));
      controls.append((imageIndex + 1) + " / " + images.length);
      button(controls, label("Next", "下一张"), () => move(1));
    }
    button(controls, "−", () => zoom(0.8)).ariaLabel = label("Zoom out", "缩小");
    button(controls, "+", () => zoom(1.25)).ariaLabel = label("Zoom in", "放大");
    if (!isImage) button(controls, label("Copy LaTeX", "复制 LaTeX"), event => copy(source, event.currentTarget));
    const close = button(controls, label("Close", "关闭"), () => viewer.close());
    if (!viewer.open) viewer.showModal();
    close.focus();
    stage.scrollTo(0, 0);
    scale = 1;
    if (isImage) item.onload = () => zoom(1);
    zoom(1);
  }
  function move(step) {
    if (imageIndex >= 0) show(images[(imageIndex + step + images.length) % images.length]);
  }
  viewer.onkeydown = event => {
    if (event.key === "ArrowRight") move(1);
    if (event.key === "ArrowLeft") move(-1);
  };
  viewer.onclick = event => { if (event.target === viewer) viewer.close(); };
  stage.addEventListener("wheel", event => {
    if (event.shiftKey) return;
    event.preventDefault();
    zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  for (const image of images) {
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.title = label("Enlarge image", "放大图片");
    image.onclick = () => show(image);
    image.onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        show(image);
      }
    };
  }
  async function copy(source, control) {
    const tex = source.querySelector("annotation")?.textContent;
    if (!tex) return;
    try {
      await navigator.clipboard.writeText(tex);
      const original = control.textContent;
      control.textContent = label("Copied", "已复制");
      setTimeout(() => { control.textContent = original; }, 1400);
    } catch {
      window.prompt(label("Copy LaTeX", "复制 LaTeX"), tex);
    }
  }
  content.querySelectorAll(".katex-display").forEach((formula, index) => {
    formula.id = "eq-" + (index + 1);
    formula.onclick = () => show(formula);
    const actions = document.createElement("span");
    actions.className = "equation-tools";
    const anchor = document.createElement("a");
    anchor.href = "#" + formula.id;
    anchor.textContent = "(" + (index + 1) + ")";
    actions.append(anchor);
    button(actions, label("Enlarge", "放大"), () => show(formula));
    button(actions, label("Copy LaTeX", "复制 LaTeX"), event => copy(formula, event.currentTarget));
    formula.after(actions);
  });
  const chapter = location.hash.match(/^#chapter-(\d+)$/);
  const target = chapter ? chapters[Number(chapter[1]) - 1] :
    location.hash.startsWith("#eq-") && document.getElementById(location.hash.slice(1));
  if (target) {
    jump(target);
    window.addEventListener("load", () => jump(target), { once: true });
  }
  update();
})();
