(() => {
  "use strict";

  const root = document.querySelector("[data-blog-activity]");
  if (!root) return;

  const { posts, labels } = JSON.parse(root.querySelector("[data-activity-data]").textContent);
  const scroll = root.querySelector("[data-activity-scroll]");
  const grid = root.querySelector("[data-activity-grid]");
  const months = root.querySelector("[data-activity-months]");
  const weekdays = root.querySelector("[data-activity-weekdays]");
  const summary = root.querySelector("[data-activity-summary]");
  const detail = root.querySelector("[data-activity-detail]");
  const checkin = root.querySelector("[data-activity-checkin]");
  const error = root.querySelector("[data-activity-error]");

  const day = 86_400_000;
  const dayCount = 365;
  const storagePrefix = "zijie-blog-checkin:";
  const locale = document.documentElement.lang.startsWith("zh") ? "zh-CN" : "en";
  const beijingDate = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
  });
  const visibleDate = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric"
  });
  const monthName = new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "short" });
  const weekdayName = new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "short" });

  function dateKey(date) {
    const parts = beijingDate.formatToParts(date);
    return ["year", "month", "day"].map(type => parts.find(part => part.type === type).value).join("-");
  }

  function startOf(key) {
    return Date.parse(key + "T00:00:00Z");
  }

  function countLabel(kind, count) {
    return labels[kind + (count === 1 ? "One" : "Many")].replace("{n}", count);
  }

  function hasCheckin(key) {
    try {
      return localStorage.getItem(storagePrefix + key) === "1";
    } catch (_) {
      return false;
    }
  }

  const postsByDate = new Map();
  for (const post of posts) {
    const key = dateKey(new Date(post.published));
    if (!postsByDate.has(key)) postsByDate.set(key, []);
    postsByDate.get(key).push(post);
  }

  let today;
  let selected;
  let cells = [];

  function renderSelection(index, focus = false) {
    if (index < 0 || index >= cells.length) return;
    if (selected !== undefined) {
      cells[selected].button.tabIndex = -1;
      cells[selected].button.setAttribute("aria-pressed", "false");
    }
    selected = index;
    const cell = cells[index];
    cell.button.tabIndex = 0;
    cell.button.setAttribute("aria-pressed", "true");
    if (focus) cell.button.focus();

    const date = document.createElement("time");
    date.dateTime = cell.key;
    date.textContent = visibleDate.format(cell.time);

    const description = document.createElement("span");
    description.textContent = describe(cell);

    detail.replaceChildren(date, description);
    if (!cell.posts.length) return;

    const articleList = document.createElement("ul");
    for (const article of cell.posts) {
      const item = articleList.appendChild(document.createElement("li"));
      const link = item.appendChild(document.createElement("a"));
      link.href = article.href;
      link.textContent = article.title;
    }
    detail.append(articleList);
  }

  function describe(cell) {
    const parts = [];
    if (cell.posts.length) parts.push(countLabel("post", cell.posts.length));
    if (cell.checked) parts.push(labels.checked);
    return parts.join(" · ") || labels.empty;
  }

  function refreshActivity(index = selected ?? cells.length - 1) {
    let articleCount = 0;
    let checkinCount = 0;
    for (const cell of cells) {
      cell.checked = hasCheckin(cell.key);
      articleCount += cell.posts.length;
      if (cell.checked) checkinCount++;
      cell.button.dataset.level = Math.min(3, cell.posts.length + Number(cell.checked));
      const description = visibleDate.format(cell.time) + " · " + describe(cell);
      cell.button.title = description;
      cell.button.setAttribute("aria-label", description);
    }
    summary.textContent = countLabel("post", articleCount) + " · " + countLabel("checkin", checkinCount);
    checkin.textContent = cells.at(-1).checked ? labels.undo : labels.record;
    renderSelection(index);
  }

  function buildCalendar() {
    const key = dateKey(new Date());
    if (today === key) return;
    today = key;
    const first = startOf(today) - (dayCount - 1) * day;
    const offset = (new Date(first).getUTCDay() + 6) % 7;
    const totalWeeks = Math.ceil((dayCount + offset) / 7);
    root.style.setProperty("--activity-weeks", totalWeeks);
    grid.replaceChildren();
    months.replaceChildren();
    weekdays.replaceChildren();
    cells = [];
    selected = undefined;

    // 2024-01-01 was a Monday. Use it to order weekday labels without a local time shift.
    const monday = Date.UTC(2024, 0, 1);
    for (const row of [1, 3, 5]) {
      const name = weekdays.appendChild(document.createElement("span"));
      name.style.gridRow = row;
      name.textContent = weekdayName.format(monday + (row - 1) * day);
    }

    let lastLabelWeek = -3;
    for (let index = 0; index < dayCount; index++) {
      const time = first + index * day;
      const date = new Date(time);
      const key = date.toISOString().slice(0, 10);
      const week = Math.floor((offset + index) / 7) + 1;
      if ((index === 0 || date.getUTCDate() === 1) && week - lastLabelWeek >= 3) {
        const name = months.appendChild(document.createElement("span"));
        name.style.gridColumn = week;
        name.textContent = monthName.format(time);
        lastLabelWeek = week;
      }

      const button = grid.appendChild(document.createElement("button"));
      button.type = "button";
      button.className = "activity-day";
      button.dataset.date = key;
      button.dataset.dayIndex = index;
      button.style.gridRow = (offset + index) % 7 + 1;
      button.style.gridColumn = week;
      button.tabIndex = -1;
      button.setAttribute("aria-pressed", "false");
      if (key === today) button.setAttribute("aria-current", "date");
      cells.push({ key, time, posts: postsByDate.get(key) || [], button });
    }

    refreshActivity();
    root.hidden = false;
    scroll.scrollLeft = scroll.scrollWidth;

    if (window.location.hash === "#blog-activity") root.scrollIntoView({ block: "start" });
  }

  grid.addEventListener("click", event => {
    const cell = event.target.closest("[data-day-index]");
    if (cell) renderSelection(Number(cell.dataset.dayIndex));
  });

  grid.addEventListener("keydown", event => {
    const cell = event.target.closest("[data-day-index]");
    if (!cell) return;
    const index = Number(cell.dataset.dayIndex);
    const targets = {
      ArrowLeft: index - 7, ArrowRight: index + 7,
      ArrowUp: index - 1, ArrowDown: index + 1,
      Home: 0, End: cells.length - 1
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    renderSelection(targets[event.key], true);
  });

  checkin.addEventListener("click", () => {
    buildCalendar();
    try {
      const key = storagePrefix + today;
      if (localStorage.getItem(key) === "1") localStorage.removeItem(key);
      else localStorage.setItem(key, "1");
      error.hidden = true;
      refreshActivity(cells.length - 1);
      scroll.scrollLeft = scroll.scrollWidth;
    } catch (_) {
      error.textContent = labels.storageError;
      error.hidden = false;
    }
  });

  const fileInput = root.querySelector('input[type="file"]');
  const zh = locale === "zh-CN";
  root.querySelector("[data-export]").onclick = () => {
    try {
      const dates = Object.keys(localStorage)
        .filter(key => key.startsWith(storagePrefix))
        .map(key => key.slice(storagePrefix.length))
        .filter(hasCheckin).sort();
      const blob = new Blob([JSON.stringify({ checkins: dates })], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "blog-checkins-" + today + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      error.textContent = zh ? "无法读取打卡记录。" : "Could not read check-ins.";
      error.hidden = false;
    }
  };
  root.querySelector("[data-import]").onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    if (!file) return;
    fileInput.value = "";
    buildCalendar();
    try {
      if (file.size > 200000) throw Error();
      const dates = JSON.parse(await file.text()).checkins;
      if (!Array.isArray(dates) || !dates.every(key =>
        typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key) &&
        key <= today && new Date(startOf(key)).toISOString().slice(0, 10) === key
      )) throw Error();
      const missing = [...new Set(dates)].filter(key => !hasCheckin(key));
      for (const key of missing) localStorage.setItem(storagePrefix + key, "1");
      error.textContent = zh ? "新增 " + missing.length + " 天打卡。" : "Days added: " + missing.length;
    } catch {
      error.textContent = zh ? "请检查文件格式和浏览器存储权限。" : "Check the file format and browser storage permissions.";
    }
    error.hidden = false;
    refreshActivity();
  };

  window.addEventListener("storage", event => {
    if (event.key === null || event.key.startsWith(storagePrefix)) refreshActivity();
  });
  window.addEventListener("focus", buildCalendar);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) buildCalendar();
  });
  buildCalendar();
})();
