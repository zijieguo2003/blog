(function () {
  "use strict";

  const html = document.documentElement;
  const appearance = window.SiteAppearance;
  const defaults = { "code-theme": "site", "ui-font": "site", "code-font": "site", "content-width": "880" };

  function readPreference(key) {
    try {
      const stored = localStorage.getItem("pref-" + key);
      if (key === "code-font" && stored === "jetbrains" && !localStorage.getItem("pref-v2")) return defaults[key];
      return stored || defaults[key];
    } catch (_) { return defaults[key]; }
  }

  function applyPreference(key, value) {
    if (key === "content-width") {
      const width = Number(value);
      if (width >= 760 && width <= 1280) html.style.setProperty("--reader-width", width + "px");
    } else {
      html.setAttribute("data-" + key, value);
    }
  }

  function savePreference(key, value) {
    applyPreference(key, value);
    try {
      localStorage.setItem("pref-" + key, value);
      localStorage.setItem("pref-v2", "1");
    } catch (_) { /* Optional. */ }
  }

  Object.keys(defaults).forEach(key => applyPreference(key, readPreference(key)));
  if (appearance) appearance.applyPalette();
  document.addEventListener("DOMContentLoaded", () => {
    const root = document.querySelector("[data-pref-switcher]");
    const toggle = root.querySelector("#pref-toggle");
    const panel = root.querySelector("#pref-panel");
    const palette = root.querySelector("[data-palette-control]");
    const motion = root.querySelector("[data-motion-control]");
    const language = document.querySelector("[data-site-language]");
    const titleEnglish = document.querySelector('meta[name="blog-ui-title"]')?.content;
    if (titleEnglish) {
      const heading = document.querySelector(".page-header h1, .post-title");
      // Archive and search headings contain icons that must stay in place.
      const titleText = heading && [...heading.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      if (titleText) {
        const label = document.createElement("span");
        label.textContent = titleText.textContent;
        label.dataset.en = titleEnglish;
        titleText.replaceWith(label);
      }
    }
    const search = document.querySelector("#searchInput");
    if (search) {
      search.dataset.enPlaceholder = "Search articles…";
      search.dataset.enLabel = "Search articles";
      search.setAttribute("aria-label", "搜索文章");
    }
    for (const [selector, translations] of [
      [".breadcrumbs a", { "主页": "Blog", "文章专题": "Article topics" }],
      [".footer a", { "ZijieGuo 的技术博客": "Zijie Guo’s blog" }],
      [".toc summary span", { "目录": "Contents" }],
      [".paginav .title", { "上一页": "Previous", "下一页": "Next" }]
    ]) {
      for (const element of document.querySelectorAll(selector)) {
        const english = translations[element.textContent.trim()];
        if (english) element.dataset.en = english;
      }
    }
    const translated = [...document.querySelectorAll("[data-en], [data-en-label], [data-en-placeholder]")];
    const chrome = [...document.querySelectorAll(".header, .profile, .topics-header, .topic-grid, .topic-section-head, .footer, #searchbox, .page-header")];

    if (titleEnglish) {
      const postTitle = document.querySelector(".post-title");
      if (postTitle) chrome.push(postTitle);
    }
    for (const entry of document.querySelectorAll(".topic-post")) entry.lang = "zh-CN";

    const canvas = document.querySelector(".blog-color-field");
    const colorField = canvas && appearance?.createColorField(canvas);
    if (canvas && !colorField) canvas.hidden = true;
    if (colorField) colorField.setColors();

    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    }

    function setLanguage() {
      if (!appearance) return;
      const zh = appearance.language() === "zh";
      for (const el of chrome) el.lang = zh ? "zh-CN" : "en";
      for (const el of translated) {
        if (el.dataset.en !== undefined) {
          if (el.dataset.zh === undefined) el.dataset.zh = el.textContent;
          el.textContent = zh ? el.dataset.zh : el.dataset.en;
        }
        for (const [attribute, suffix] of [["aria-label", "Label"], ["placeholder", "Placeholder"]]) {
          const english = el.dataset["en" + suffix];
          if (english === undefined) continue;
          const fallback = "zh" + suffix;
          if (el.dataset[fallback] === undefined) el.dataset[fallback] = el.getAttribute(attribute) || "";
          el.setAttribute(attribute, zh ? el.dataset[fallback] : english);
        }
      }
      language.textContent = zh ? "English" : "中文";
      language.setAttribute("aria-label", zh ? "Switch to English" : "切换到中文");
      palette.replaceChildren(...appearance.palettes.map(entry => new Option(entry[zh ? 1 : 2], entry[0])));
      palette.value = appearance.currentPalette()[0];
      setMotion();
    }

    function setMotion() {
      const playing = appearance.playing();
      const zh = appearance.language() === "zh";
      html.dataset.siteMotion = playing ? "play" : "pause";
      if (colorField) colorField.sync();
      motion.textContent = playing ? (zh ? "暂停流动" : "Pause motion") : (zh ? "播放流动" : "Play motion");
    }

    if (appearance) {
      setLanguage();
      language.hidden = false;
      language.addEventListener("click", () => appearance.set("language", appearance.language() === "zh" ? "en" : "zh"));
      palette.addEventListener("change", () => appearance.set("palette", palette.value));
      motion.addEventListener("click", () => appearance.set("motion", appearance.playing() ? "pause" : "play"));
      window.addEventListener("zijie:appearance", event => {
        if (event.detail === "language") setLanguage();
        if (event.detail === "motion") setMotion();
        if (event.detail === "palette") {
          appearance.applyPalette();
          if (colorField) colorField.setColors();
          palette.value = appearance.currentPalette()[0];
        }
      });
    } else {
      palette.closest("label").hidden = true;
      motion.hidden = true;
    }

    for (const select of root.querySelectorAll("[data-pref-select]")) {
      const key = select.dataset.prefSelect;
      select.value = readPreference(key);
      if (!select.value) {
        select.value = defaults[key];
        applyPreference(key, select.value);
      }
      select.addEventListener("change", () => savePreference(key, select.value));
    }
    const width = root.querySelector("[data-pref-range]");
    const widthLabel = root.querySelector("[data-pref-output]");
    width.value = readPreference("content-width");
    widthLabel.value = width.value + "px";
    width.addEventListener("input", () => {
      widthLabel.value = width.value + "px";
      savePreference("content-width", width.value);
    });

    root.hidden = false;
    toggle.addEventListener("click", () => setOpen(panel.hidden));
    document.addEventListener("click", event => {
      if (!root.contains(event.target)) setOpen(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !panel.hidden) {
        setOpen(false);
        toggle.focus();
      }
    });
  });
}());
