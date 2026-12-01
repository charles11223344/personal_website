(function () {
  "use strict";

  const toast = document.getElementById("toast");
  let toastTimer = 0;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.hidden = true;
    }, 2400);
  }

  if (window.LemonContactForm) {
    window.LemonContactForm.initContactForm({
      root: document,
      fetchImpl: window.fetch.bind(window),
      createFormData: function (form) {
        return new FormData(form);
      },
    });
  }

  (function initMobileNavigation() {
    const toggle = document.querySelector(".nav-toggle");
    const nav = document.getElementById("primary-navigation");
    const label = document.getElementById("nav-toggle-label");
    if (!toggle || !nav) return;

    document.documentElement.classList.add("nav-enhanced");
    toggle.hidden = false;

    function setOpen(open, restoreFocus) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (label) label.textContent = open ? "关闭主导航" : "打开主导航";
      if (!open && restoreFocus) toggle.focus();
    }

    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true", false);
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setOpen(false, false);
    });

    document.addEventListener("click", function (event) {
      if (toggle.getAttribute("aria-expanded") !== "true") return;
      if (toggle.contains(event.target) || nav.contains(event.target)) return;
      setOpen(false, false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setOpen(false, true);
      }
    });

    const desktopQuery = window.matchMedia("(min-width: 681px)");
    const closeAtDesktop = function (event) {
      if (event.matches) setOpen(false, false);
    };
    if (desktopQuery.addEventListener) desktopQuery.addEventListener("change", closeAtDesktop);
    else desktopQuery.addListener(closeAtDesktop);
  })();

  (function initDashboardTabs() {
    const tabs = [...document.querySelectorAll(".dashboard-tab")];
    const panels = [...document.querySelectorAll("[data-dashboard-panel]")];
    if (!tabs.length || !panels.length) return;

    const panelIds = new Set(panels.map((panel) => panel.id));
    document.documentElement.classList.add("dashboard-enhanced");

    function activate(panelId, options) {
      const settings = options || {};
      const nextId = panelIds.has(panelId) ? panelId : panels[0].id;
      for (const panel of panels) panel.hidden = panel.id !== nextId;
      for (const tab of tabs) {
        const selected = tab.dataset.panel === nextId;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected && settings.focus) tab.focus();
      }
      if (settings.updateHash) history.replaceState(null, "", "#" + nextId);
      if (settings.scroll) {
        document.querySelector(".dashboard-tabs-wrap").scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "start",
        });
      }
    }

    for (const tab of tabs) {
      tab.addEventListener("click", function () {
        activate(tab.dataset.panel, { updateHash: true, scroll: true });
      });
      tab.addEventListener("keydown", function (event) {
        const current = tabs.indexOf(tab);
        let next = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % tabs.length;
        if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + tabs.length) % tabs.length;
        if (event.key === "Home") next = 0;
        if (event.key === "End") next = tabs.length - 1;
        if (next === null) return;
        event.preventDefault();
        activate(tabs[next].dataset.panel, { focus: true, updateHash: true });
      });
    }

    document.addEventListener("click", function (event) {
      const link = event.target.closest && event.target.closest('a[href^="#"]');
      if (!link) return;
      const panelId = decodeURIComponent(link.hash.slice(1));
      if (panelIds.has(panelId)) activate(panelId);
    }, true);

    window.addEventListener("hashchange", function () {
      const panelId = decodeURIComponent(location.hash.slice(1));
      if (panelIds.has(panelId)) activate(panelId);
    });

    const initialPanel = decodeURIComponent(location.hash.slice(1));
    const hasInitialPanel = panelIds.has(initialPanel);
    activate(hasInitialPanel ? initialPanel : panels[0].id);
    if (hasInitialPanel) {
      window.requestAnimationFrame(function () {
        document.querySelector(".dashboard-tabs-wrap").scrollIntoView({ block: "start" });
      });
    }
  })();

  const shareButton = document.getElementById("share-site");
  if (shareButton) {
    shareButton.addEventListener("click", async function () {
      const shareData = {
        title: shareButton.dataset.shareTitle || document.title,
        text: "每周美股预测与 AI 科技股复盘，推荐给你：",
        url: location.origin + location.pathname,
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
          return;
        }
        await navigator.clipboard.writeText(shareData.title + " " + shareData.url);
        showToast("链接已复制，快去分享给朋友吧");
      } catch (error) {
        if (error && error.name === "AbortError") return;
        showToast("复制失败，请手动复制地址栏链接");
      }
    });
  }

  function formatTitle(title) {
    return String(title || "")
      .replace(/^\d{8}\s*/, "")
      .replace(/--/g, "：");
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el && value != null) el.textContent = value;
  }

  function renderLevels(levels) {
    const list = document.getElementById("hero-feature-levels");
    if (!list || !Array.isArray(levels) || !levels.length) return;
    list.replaceChildren(
      ...levels.slice(0, 3).map(function (level) {
        const item = document.createElement("li");
        const symbol = document.createElement("strong");
        symbol.textContent = level.symbol;
        const support = document.createElement("span");
        support.textContent = "支撑 " + (level.support || "--");
        const resistance = document.createElement("span");
        resistance.textContent = "压力 " + (level.resistance || "--");
        item.append(symbol, support, resistance);
        return item;
      }),
    );
  }

  function enhanceCards(articles) {
    const byUrl = new Map(articles.map((article) => [article.url, article]));
    document.querySelectorAll("#articles .article-card").forEach(function (card) {
      const link = card.querySelector("h3 a");
      const article = link && byUrl.get(link.getAttribute("href"));
      if (!article || card.querySelector(".article-meta")) return;
      const meta = document.createElement("div");
      meta.className = "article-meta";
      if (article.readingMinutes) {
        const minutes = document.createElement("span");
        minutes.textContent = "约 " + article.readingMinutes + " 分钟";
        meta.append(minutes);
      }
      card.append(meta);
    });
  }

  fetch("data/research.json", { cache: "no-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (data) {
      const articles = Array.isArray(data.articles) ? data.articles : [];
      setText("stat-articles", data.articleCount || articles.length);
      if (Array.isArray(data.symbols) && data.symbols.length) setText("stat-symbols", data.symbols.length);

      const latest = articles[0];
      if (latest) {
        const featureLink = document.getElementById("hero-feature-link");
        if (featureLink) {
          featureLink.href = latest.url;
          featureLink.textContent = formatTitle(latest.title);
        }
        const heroLink = document.getElementById("hero-latest-link");
        if (heroLink) heroLink.href = latest.url;
        const dateEl = document.getElementById("hero-feature-date");
        if (dateEl) {
          dateEl.dateTime = latest.date;
          dateEl.textContent = latest.date;
        }
        if (latest.readingMinutes) setText("hero-feature-meta", "约 " + latest.readingMinutes + " 分钟阅读");
        renderLevels(latest.levels);
      }
      enhanceCards(articles);
    })
    .catch(function () {
      /* The static fallback content in index.html remains visible. */
    });
})();
