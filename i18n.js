(function exposeLemonI18n(root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LemonI18n = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function lemonI18nFactory() {
  "use strict";

  const STORAGE_KEY = "lemon-lang";
  const listeners = new Set();

  const KIND_EN = Object.freeze({
    周度剧本: "Weekly Playbook",
    周中总结: "Midweek Recap",
    本周展望: "This Week's Outlook",
    下周展望: "Weekly Outlook",
    下周预测: "Weekly Forecast",
    下周剧本: "Weekly Playbook",
    周中剧本: "Midweek Playbook",
    盘前剧本: "Premarket Playbook",
    Fed攻防: "Fed Playbook",
    下周故事: "Weekly Notes",
    美股总结: "Market Recap",
  });

  const TOPIC_EN = Object.freeze({
    ai: "AI & Semis",
    macro: "Macro & Rates",
    earnings: "Earnings",
    cashflow: "Financing & Cash Flow",
    energy: "Gold & Energy",
    review: "Trading & Recaps",
    policy: "Policy & Elections",
  });

  const EVENT_TYPE_EN = Object.freeze({
    宏观: "Macro",
    财报: "Earnings",
    营收: "Revenue",
    观察: "Watch",
    休市安排: "Holiday",
  });

  const ARTICLE_EN = Object.freeze({
    "articles/2026-12-07-23h-trading-fomc-nvda-10q-week.html": {
      topline: "This Week's Outlook",
      title: "23-Hour US Trading Begins! AI Selloff — Final Flush on Wednesday or Start of a Bigger Storm?",
      heroDesc:
        "After SOX plunged 6.40%, markets face 23-hour trading, FOMC, CPI, NVDA's 10-Q window, and AVGO earnings — plus support/resistance for 7 key stocks and SPCX's lockup alert.",
      desc: "After SOX fell 6.40% amid defensive rotation, Lemon breaks down NVDA's delayed 10-Q, AI cash flow & IOR import rules, SPCX's $105.3B lockup expiration, support/resistance for 7 key stocks, and the FOMC/CPI/AVGO earnings calendar.",
      tags: ["23H Trading", "FOMC / CPI", "NVDA 10-Q"],
    },
    "articles/2026-12-02-midweek-flows-options-yields.html": {
      topline: "Midweek Recap",
      title: "Midweek US Market Recap & Quietly Rotating Capital",
      desc: "With the 10Y Treasury holding above 5% and options positioning diverging, Lemon covers Buffett's passing, Google's data center investment & BE on-site power, plus NVDA, MRVL, MU, CRWV, BE, SNOW, CRM, and gold levels ahead of Dec 7.",
      tags: ["10Y Above 5%", "Options Split", "AI Power / BE"],
    },
    "articles/2026-11-29-rebound-or-bull-trap-week.html": {
      topline: "Weekly Outlook",
      title: "Week Ahead Playbook: Dip-Buying Opportunity vs. Bull Trap?",
      desc: "True rebound or bull trap? Reviewing market breadth, NVDA's export-control hearing, MRVL/CRM/SNOW earnings, and November payrolls — plus overnight levels and support/resistance for 7 stocks, gold, S&P 500, QQQ, and SOXL.",
      tags: ["Rebound Test", "NVDA Hearing", "NFP & Earnings"],
    },
    "articles/2026-11-25-thanksgiving-deep-v-ai-risk.html": {
      topline: "Midweek Recap",
      title: "Pre-Thanksgiving V-Recovery: Institutional Dip-Buying or Another Trap?",
      desc: "A sharp V-shaped bounce does not guarantee a bottom. Reviewing PCE, tariff proposals, AI financing risks, key levels for 7 stocks, COMEX gold ranges, and Thanksgiving / Black Friday trading hours.",
      tags: ["Thanksgiving", "AI Financing", "COMEX Gold"],
    },
    "articles/2026-11-22-thanksgiving-week-pce-gold.html": {
      topline: "Weekly Outlook",
      title: "Before Thanksgiving: Slow Bottoming or a 50%+ Snapback?",
      desc: "Overnight bounces don't guarantee cash-session follow-through. Focusing on PCE, 10Y yields, HPE/DELL/HP/Workday earnings, and support/resistance for 7 stocks plus gold.",
      tags: ["PCE & Inflation", "AI Servers", "Holiday Liquidity"],
    },
    "articles/2026-11-18-midweek-nvda-ant-ipo.html": {
      topline: "Midweek Recap",
      title: "Strong Midweek Earnings, Flat Index — Will the ANT IPO Rescue Sentiment?",
      desc: "Balancing strong NVDA results against gross-margin pressure, mapping three first-day scenarios for ANT, levels for 6 stocks, gold ranges, and key events for Nov 19–20.",
      tags: ["NVDA Earnings", "ANT Debut", "Cash Flow"],
    },
    "articles/2026-11-16-nvda-fed-ipo-week.html": {
      topline: "Weekly Outlook",
      title: "Next Week's US Market Outlook: Dip First, Rally Later?",
      desc: "Tracking tech financing chains as yields climb, with key levels for 7 stocks and gold ahead of NVDA earnings, Fed minutes, and Anthropic's expected listing.",
      tags: ["NVDA Earnings", "Fed Minutes", "IPO & Liquidity"],
    },
  });

  function normalize(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "en" || raw === "en-us" || raw === "english") return "en";
    if (raw === "zh" || raw === "zh-cn" || raw === "cn") return "zh";
    return null;
  }

  function readStorage() {
    try {
      return normalize(typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null);
    } catch (_error) {
      return null;
    }
  }

  function writeStorage(lang) {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, lang);
    } catch (_error) {}
  }

  function readUrlLang() {
    try {
      if (typeof location === "undefined") return null;
      return normalize(new URLSearchParams(location.search).get("lang"));
    } catch (_error) {
      return null;
    }
  }

  const initialUrlLang = readUrlLang();
  let currentLang = initialUrlLang || readStorage() || "zh";
  if (initialUrlLang) writeStorage(initialUrlLang);

  function syncDocumentLang() {
    if (typeof document === "undefined" || !document.documentElement) return;
    document.documentElement.lang = currentLang === "en" ? "en" : "zh-CN";
    document.documentElement.dataset.lang = currentLang;
  }

  syncDocumentLang();

  function getLang() {
    return currentLang;
  }

  function isEn() {
    return currentLang === "en";
  }

  function t(zh, en) {
    return currentLang === "en" ? en : zh;
  }

  function applyAttr(el, attr, enKey, zhKey) {
    const enVal = el.dataset[enKey];
    if (enVal === undefined) return;
    if (el.dataset[zhKey] === undefined) {
      el.dataset[zhKey] = el.getAttribute(attr) || "";
    }
    el.setAttribute(attr, currentLang === "en" ? enVal : el.dataset[zhKey]);
  }

  function apply(root) {
    if (typeof document === "undefined") return;
    const scope = root || document;

    if (scope === document && document.body && document.body.dataset.i18nDocTitle !== undefined) {
      if (document.body.dataset.i18nZhDocTitle === undefined) {
        document.body.dataset.i18nZhDocTitle = document.title;
      }
      document.title = currentLang === "en" ? document.body.dataset.i18nDocTitle : document.body.dataset.i18nZhDocTitle;
    }

    scope.querySelectorAll("[data-i18n]").forEach(function (el) {
      if (el.dataset.i18nZh === undefined) el.dataset.i18nZh = el.textContent;
      el.textContent = currentLang === "en" ? el.dataset.i18n : el.dataset.i18nZh;
    });

    scope.querySelectorAll("[data-i18n-html]").forEach(function (el) {
      if (el.dataset.i18nZhHtml === undefined) el.dataset.i18nZhHtml = el.innerHTML;
      el.innerHTML = currentLang === "en" ? el.dataset.i18nHtml : el.dataset.i18nZhHtml;
    });

    scope.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      applyAttr(el, "placeholder", "i18nPlaceholder", "i18nZhPlaceholder");
    });

    scope.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      applyAttr(el, "aria-label", "i18nAria", "i18nZhAria");
    });

    scope.querySelectorAll("[data-i18n-title]").forEach(function (el) {
      applyAttr(el, "title", "i18nTitle", "i18nZhTitle");
    });

    scope.querySelectorAll("[data-i18n-alt]").forEach(function (el) {
      applyAttr(el, "alt", "i18nAlt", "i18nZhAlt");
    });

    scope.querySelectorAll("[data-i18n-share]").forEach(function (el) {
      applyAttr(el, "data-share-title", "i18nShare", "i18nZhShare");
    });
  }

  function syncButtons(root) {
    if (typeof document === "undefined") return;
    const scope = root || document;
    const nextLabel = currentLang === "en" ? "切换为中文" : "Switch language to English";
    scope.querySelectorAll("[data-lang-toggle]").forEach(function (button) {
      button.setAttribute("aria-label", nextLabel);
      button.setAttribute("title", nextLabel);
      button.setAttribute("aria-pressed", String(currentLang === "en"));
      button.dataset.activeLang = currentLang;
      button.querySelectorAll("[data-lang-opt]").forEach(function (span) {
        span.classList.toggle("is-active", span.dataset.langOpt === currentLang);
      });
    });
  }

  function mountButton(button) {
    if (!button || button.dataset.langBound === "1") return;
    button.dataset.langBound = "1";
    button.addEventListener("click", function () {
      toggleLang();
    });
    syncButtons(button.parentElement || document);
  }

  function mountAllButtons(root) {
    if (typeof document === "undefined") return;
    const scope = root || document;
    scope.querySelectorAll("[data-lang-toggle]").forEach(mountButton);
    syncButtons(scope);
  }

  function createToggleButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "lang-switch";
    button.setAttribute("data-lang-toggle", "");
    button.innerHTML =
      '<span class="lang-opt" data-lang-opt="zh">中</span>' +
      '<span class="lang-opt" data-lang-opt="en">EN</span>';
    mountButton(button);
    return button;
  }

  function setLang(next, options) {
    const normalized = normalize(next);
    if (!normalized) return currentLang;
    const settings = options || {};
    const changed = normalized !== currentLang;
    currentLang = normalized;
    syncDocumentLang();

    if (settings.persist !== false) writeStorage(currentLang);

    if (settings.syncUrl !== false && typeof location !== "undefined" && typeof history !== "undefined") {
      try {
        const url = new URL(location.href);
        if (url.searchParams.has("lang")) {
          if (currentLang === "en") url.searchParams.set("lang", "en");
          else url.searchParams.delete("lang");
          if (url.href !== location.href) history.replaceState(history.state, "", url);
        }
      } catch (_error) {}
    }

    apply(document);
    syncButtons(document);

    if (changed || settings.forceNotify) {
      listeners.forEach(function (fn) {
        try {
          fn(currentLang);
        } catch (_error) {}
      });
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("lemon:langchange", { detail: { lang: currentLang } }));
      }
    }
    return currentLang;
  }

  function toggleLang() {
    return setLang(currentLang === "en" ? "zh" : "en");
  }

  function onChange(fn) {
    if (typeof fn !== "function") return function () {};
    listeners.add(fn);
    return function () {
      listeners.delete(fn);
    };
  }

  function translateKind(kind) {
    if (currentLang !== "en") return kind || "";
    return KIND_EN[kind] || kind || "";
  }

  function translateTopic(id, fallback) {
    if (currentLang !== "en") return fallback || id || "";
    return TOPIC_EN[id] || fallback || id || "";
  }

  function translateEventType(type) {
    if (currentLang !== "en") return type || "";
    return EVENT_TYPE_EN[type] || type || "";
  }

  function localizeEvent(event) {
    if (!event) return event;
    if (currentLang !== "en") {
      return {
        type: event.type,
        symbol: event.symbol,
        title: event.title,
        focus: event.focus,
        tags: Array.isArray(event.tags) ? event.tags : [],
      };
    }
    return {
      type: translateEventType(event.type),
      symbol: event.symbolEn || event.symbol,
      title: event.titleEn || event.title,
      focus: event.focusEn || event.focus,
      tags: Array.isArray(event.tagsEn) ? event.tagsEn : Array.isArray(event.tags) ? event.tags : [],
    };
  }

  function formatLevelText(value) {
    if (!value) return currentLang === "en" ? "Not listed" : "未列出";
    return currentLang === "en" ? String(value).replace(/、/g, ", ") : String(value);
  }

  function getArticleMeta(url) {
    if (currentLang !== "en" || !url) return null;
    return ARTICLE_EN[url] || null;
  }

  function boot() {
    syncDocumentLang();
    mountAllButtons(document);
    apply(document);
    syncButtons(document);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot, { once: true });
    } else {
      boot();
    }
  }

  return Object.freeze({
    STORAGE_KEY,
    ARTICLE_EN,
    getLang,
    isEn,
    t,
    setLang,
    toggleLang,
    apply,
    syncButtons,
    mountButton,
    mountAllButtons,
    createToggleButton,
    onChange,
    translateKind,
    translateTopic,
    translateEventType,
    localizeEvent,
    formatLevelText,
    getArticleMeta,
  });
});
