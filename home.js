(function () {
  "use strict";

  const i18n = window.LemonI18n;
  const isEn = function () {
    return Boolean(i18n && i18n.isEn());
  };
  const tr = function (zh, en) {
    return isEn() ? en : zh;
  };

  const toast = document.getElementById("toast");
  let toastTimer = 0;
  let latestArticle = null;
  let loadedArticles = [];
  let staticHeroDescZh = null;
  let staticHeroTitleZh = null;
  let staticHeroUrl = "";
  let staticHeroLevelsZh = null;
  let staticHeroMetaZh = null;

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

  let syncNavLabel = function () {};
  (function initMobileNavigation() {
    const toggle = document.querySelector(".nav-toggle");
    const nav = document.getElementById("primary-navigation");
    const label = document.getElementById("nav-toggle-label");
    if (!toggle || !nav) return;

    document.documentElement.classList.add("nav-enhanced");
    toggle.hidden = false;

    syncNavLabel = function () {
      const open = toggle.getAttribute("aria-expanded") === "true";
      if (label) {
        label.textContent = open
          ? tr("关闭主导航", "Close primary navigation")
          : tr("打开主导航", "Open primary navigation");
      }
    };

    function setOpen(open, restoreFocus) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      syncNavLabel();
      if (!open && restoreFocus) toggle.focus();
    }

    syncNavLabel();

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
        text: tr(
          "每周美股预测与 AI 科技股复盘，推荐给你：",
          "Weekly US stock outlook & AI tech recaps — worth a read:",
        ),
        url: location.origin + location.pathname,
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
          return;
        }
        await navigator.clipboard.writeText(shareData.title + " " + shareData.url);
        showToast(tr("链接已复制，快去分享给朋友吧", "Link copied — ready to share!"));
      } catch (error) {
        if (error && error.name === "AbortError") return;
        showToast(tr("复制失败，请手动复制地址栏链接", "Copy failed — please copy the URL from your browser."));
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

  function snapshotStaticHero() {
    const featureLink = document.getElementById("hero-feature-link");
    const descEl = document.getElementById("hero-feature-desc");
    const levelsEl = document.getElementById("hero-feature-levels");
    const metaEl = document.getElementById("hero-feature-meta");
    if (featureLink && staticHeroTitleZh === null) {
      staticHeroTitleZh = featureLink.textContent;
      staticHeroUrl = featureLink.getAttribute("href") || "";
    }
    if (descEl && staticHeroDescZh === null) staticHeroDescZh = descEl.textContent;
    if (levelsEl && staticHeroLevelsZh === null) staticHeroLevelsZh = levelsEl.innerHTML;
    if (metaEl && staticHeroMetaZh === null) staticHeroMetaZh = metaEl.textContent;
  }

  function renderLevels(levels) {
    const list = document.getElementById("hero-feature-levels");
    if (!list || !Array.isArray(levels) || !levels.length) return;
    const supportPrefix = tr("支撑 ", "Support ");
    const resistancePrefix = tr("压力 ", "Resistance ");
    list.replaceChildren(
      ...levels.slice(0, 3).map(function (level) {
        const item = document.createElement("li");
        const symbol = document.createElement("strong");
        symbol.textContent = level.symbol;
        const support = document.createElement("span");
        const supVal = i18n && level.support ? i18n.formatLevelText(level.support) : level.support || "--";
        support.textContent = supportPrefix + supVal;
        const resistance = document.createElement("span");
        const resVal = i18n && level.resistance ? i18n.formatLevelText(level.resistance) : level.resistance || "--";
        resistance.textContent = resistancePrefix + resVal;
        item.append(symbol, support, resistance);
        return item;
      }),
    );
  }

  function applyHeroFeatureLanguage() {
    snapshotStaticHero();
    const featureLink = document.getElementById("hero-feature-link");
    const descEl = document.getElementById("hero-feature-desc");
    const url = (latestArticle && latestArticle.url) || staticHeroUrl;
    const enMeta = i18n ? i18n.getArticleMeta(url) : null;

    if (featureLink) {
      if (latestArticle) featureLink.href = latestArticle.url;
      featureLink.textContent = enMeta
        ? enMeta.title
        : latestArticle
          ? formatTitle(latestArticle.title)
          : staticHeroTitleZh || featureLink.textContent;
    }

    if (descEl) {
      descEl.textContent = enMeta
        ? enMeta.heroDesc || enMeta.desc
        : staticHeroDescZh || descEl.textContent;
    }

    if (latestArticle && latestArticle.readingMinutes) {
      setText(
        "hero-feature-meta",
        tr(
          "约 " + latestArticle.readingMinutes + " 分钟阅读",
          "~" + latestArticle.readingMinutes + " min read · Chinese post",
        ),
      );
    } else if (staticHeroMetaZh) {
      const match = staticHeroMetaZh.match(/(\d+)/);
      setText(
        "hero-feature-meta",
        isEn() && match ? "~" + match[1] + " min read · Chinese post" : staticHeroMetaZh,
      );
    }

    if (latestArticle && Array.isArray(latestArticle.levels) && latestArticle.levels.length) {
      renderLevels(latestArticle.levels);
    } else if (staticHeroLevelsZh) {
      const list = document.getElementById("hero-feature-levels");
      if (list) {
        list.innerHTML = isEn()
          ? staticHeroLevelsZh
              .replace(/支撑 /g, "Support ")
              .replace(/压力 /g, "Resistance ")
              .replace(/、/g, ", ")
          : staticHeroLevelsZh;
      }
    }
  }

  function localizeHomepageCards() {
    const byUrl = new Map(loadedArticles.map((article) => [article.url, article]));
    document.querySelectorAll("#articles .article-card").forEach(function (card) {
      const link = card.querySelector("h3 a");
      if (!link) return;
      const url = link.getAttribute("href") || "";
      const enMeta = i18n ? i18n.getArticleMeta(url) : null;

      if (link.dataset.zhTitle === undefined) link.dataset.zhTitle = link.textContent;
      link.textContent = enMeta ? enMeta.title : link.dataset.zhTitle;

      const summary = card.querySelector(":scope > p");
      if (summary) {
        if (summary.dataset.zhDesc === undefined) summary.dataset.zhDesc = summary.textContent;
        summary.textContent = enMeta ? enMeta.desc : summary.dataset.zhDesc;
      }

      const kindSpan = card.querySelector(".article-topline > span:first-child");
      if (kindSpan) {
        if (kindSpan.dataset.zhKind === undefined) kindSpan.dataset.zhKind = kindSpan.textContent;
        kindSpan.textContent = isEn()
          ? (enMeta && enMeta.topline) || (i18n ? i18n.translateKind(kindSpan.dataset.zhKind) : kindSpan.dataset.zhKind)
          : kindSpan.dataset.zhKind;
      }

      const statusSpan = card.querySelector(".article-topline > span:nth-child(2)");
      if (statusSpan) {
        if (statusSpan.dataset.zhStatus === undefined) statusSpan.dataset.zhStatus = statusSpan.textContent;
        statusSpan.textContent = isEn() && statusSpan.dataset.zhStatus === "已同步" ? "Synced" : statusSpan.dataset.zhStatus;
      }

      const tags = card.querySelectorAll(".tag-row .tag");
      tags.forEach(function (tagEl, idx) {
        if (tagEl.dataset.zhTag === undefined) tagEl.dataset.zhTag = tagEl.textContent;
        tagEl.textContent = enMeta && enMeta.tags && enMeta.tags[idx] ? enMeta.tags[idx] : tagEl.dataset.zhTag;
      });

      const article = byUrl.get(url);
      let meta = card.querySelector(".article-meta");
      if (article && !meta) {
        meta = document.createElement("div");
        meta.className = "article-meta";
        card.append(meta);
      }
      if (meta && article && article.readingMinutes) {
        meta.innerHTML = "";
        const minutes = document.createElement("span");
        minutes.textContent = tr("约 " + article.readingMinutes + " 分钟", "~" + article.readingMinutes + " min");
        meta.append(minutes);
        if (isEn()) {
          const badge = document.createElement("span");
          badge.className = "lang-origin-badge";
          badge.textContent = "CN";
          badge.title = "Full post in Chinese";
          meta.append(badge);
        }
      }
    });
  }

  function refreshContactStatusLanguage() {
    const status = document.querySelector("[data-contact-status]");
    if (!status || !status.textContent) return;
    if (status.dataset.state === "success") {
      status.textContent = tr(
        "留言已发送，谢谢！我会通过邮件查看。",
        "Message sent — thank you! I'll check it via email.",
      );
    } else if (status.dataset.state === "error") {
      status.textContent = tr(
        "暂时无法发送，请稍后再试或直接发送邮件。",
        "Unable to send right now. Please try again later or send an email.",
      );
    }
  }

  function applyHomeLanguage() {
    syncNavLabel();
    applyHeroFeatureLanguage();
    localizeHomepageCards();
    refreshContactStatusLanguage();
  }

  applyHomeLanguage();
  if (i18n) i18n.onChange(applyHomeLanguage);

  fetch("data/research.json", { cache: "no-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (data) {
      loadedArticles = Array.isArray(data.articles) ? data.articles : [];
      setText("stat-articles", data.articleCount || loadedArticles.length);
      if (Array.isArray(data.symbols) && data.symbols.length) setText("stat-symbols", data.symbols.length);

      latestArticle = loadedArticles[0] || null;
      if (latestArticle) {
        const heroLink = document.getElementById("hero-latest-link");
        if (heroLink) heroLink.href = latestArticle.url;
        const dateEl = document.getElementById("hero-feature-date");
        if (dateEl) {
          dateEl.dateTime = latestArticle.date;
          dateEl.textContent = latestArticle.date;
        }
      }
      applyHomeLanguage();
    })
    .catch(function () {
      /* The static fallback content in index.html remains visible. */
    });
})();
