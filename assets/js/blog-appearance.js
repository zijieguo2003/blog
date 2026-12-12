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
    const zh = html.lang.startsWith("zh");
    let switchingByLink = false;

    const canvas = document.querySelector(".blog-color-field");
    const colorField = canvas && appearance?.createColorField(canvas);
    if (canvas && !colorField) canvas.hidden = true;
    if (colorField) colorField.setColors();

    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    }

    function setMotion() {
      const playing = appearance.playing();
      html.dataset.siteMotion = playing ? "play" : "pause";
      if (colorField) colorField.sync();
      motion.textContent = playing ? motion.dataset.pause : motion.dataset.play;
    }

    if (appearance) {
      palette.replaceChildren(...appearance.palettes.map(entry => new Option(entry[zh ? 1 : 2], entry[0])));
      palette.value = appearance.currentPalette()[0];
      setMotion();

      // A shared explicit article URL keeps its language. The entry page remembers the user's selection.
      if (language.hasAttribute("data-default-home") && appearance.language() === language.hreflang) {
        const destination = new URL(language.href);
        destination.hash = window.location.hash;
        window.location.replace(destination);
        return;
      }
      function syncTopic() {
        const card = document.getElementById(decodeTopic())?.closest(".topic-card");
        if (document.querySelector(".topic-grid")) language.hash = card?.id || "";
      }
      function decodeTopic() {
        try { return decodeURIComponent(location.hash.slice(1)); }
        catch { return ""; }
      }
      syncTopic();
      window.addEventListener("hashchange", syncTopic);
      language.addEventListener("click", () => {
        syncTopic();
        switchingByLink = true;
        appearance.set("language", language.hreflang);
      });
      palette.addEventListener("change", () => appearance.set("palette", palette.value));
      motion.addEventListener("click", () => appearance.set("motion", appearance.playing() ? "pause" : "play"));
      window.addEventListener("zijie:appearance", event => {
        if (event.detail === "language" && !switchingByLink && appearance.language() === language.hreflang) {
          window.location.replace(language.href);
        }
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
