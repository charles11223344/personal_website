(() => {
  "use strict";

  const STORAGE_KEY = "lemon-lang";

  function normalizeLang(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "en" || raw === "en-us" || raw === "english") return "en";
    if (raw === "zh" || raw === "zh-cn" || raw === "cn") return "zh";
    return null;
  }

  function readStoredLang() {
    try {
      return normalizeLang(localStorage.getItem(STORAGE_KEY));
    } catch (_error) {
      return null;
    }
  }

  function writeStoredLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (_error) {}
  }

  const urlLang = normalizeLang(new URLSearchParams(location.search).get("lang"));
  let currentLang = urlLang || readStoredLang() || "zh";
  if (urlLang) writeStoredLang(currentLang);

  const progress = document.createElement("div");
  progress.className = "article-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.prepend(progress);

  const topButton = document.createElement("button");
  topButton.className = "reading-top";
  topButton.type = "button";
  topButton.setAttribute("aria-label", "返回文章顶部");
  topButton.textContent = "↑";
  document.body.append(topButton);

  // Mount top-right language toggle inside the article header
  const navWrap = document.querySelector(".site-header .nav-wrap");
  const navLink = navWrap ? navWrap.querySelector(".nav-link") : null;
  const langButton = document.createElement("button");
  langButton.type = "button";
  langButton.className = "lang-switch";
  langButton.setAttribute("data-lang-toggle", "");
  langButton.innerHTML =
    '<span class="lang-opt" data-lang-opt="zh">中</span>' +
    '<span class="lang-opt" data-lang-opt="en">EN</span>';

  if (navWrap) {
    const actions = document.createElement("div");
    actions.className = "article-header-actions";
    if (navLink) actions.append(navLink);
    actions.append(langButton);
    navWrap.append(actions);
  }

  // Subtle notice banner shown only when viewing a Chinese article in English UI mode
  const articleEl = document.querySelector("#article-content article") || document.querySelector("article");
  let langBanner = null;
  if (articleEl) {
    langBanner = document.createElement("div");
    langBanner.className = "archive-lang-notice article-lang-banner";
    langBanner.hidden = true;
    const textSpan = document.createElement("span");
    textSpan.textContent =
      "This article is archived in its original Chinese (first published on WeChat 「东左耳清濛」). Navigation is displayed in English.";
    const switchZhBtn = document.createElement("button");
    switchZhBtn.type = "button";
    switchZhBtn.textContent = "Switch to 中文";
    switchZhBtn.addEventListener("click", () => setLang("zh"));
    langBanner.append(textSpan, switchZhBtn);
    articleEl.prepend(langBanner);
  }

  // Snapshot original Chinese shell copy so switching EN -> ZH restores verbatim text
  const skipLink = document.querySelector(".skip-link");
  const skipZh = skipLink ? skipLink.textContent : "";
  const brandSpan = document.querySelector(".site-header .brand span");
  const brandTextNode = brandSpan
    ? [...brandSpan.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    : null;
  const brandZh = brandTextNode ? brandTextNode.textContent : "";
  const navLinkZh = navLink ? navLink.textContent : "";
  const tocHeading = document.querySelector(".toc-card h2");
  const tocHeadingZh = tocHeading ? tocHeading.textContent : "";
  const qrHeading = document.querySelector(".qr-card h2");
  const qrHeadingZh = qrHeading ? qrHeading.textContent : "";
  const qrPlaceholder = document.querySelector(".qr-placeholder");
  const qrPlaceholderZh = qrPlaceholder ? qrPlaceholder.textContent : "";
  const wechatLinks = [...document.querySelectorAll('.article-hero .meta a[href*="mp.weixin.qq.com"]')].map((a) => ({
    el: a,
    zh: a.textContent,
  }));
  const footerInner = document.querySelector(".site-footer .footer-inner");
  const footerZh = footerInner ? footerInner.innerHTML : "";

  function applyArticleShellLang() {
    const en = currentLang === "en";
    document.documentElement.lang = en ? "en" : "zh-CN";
    document.documentElement.dataset.lang = currentLang;

    const nextLabel = en ? "切换为中文" : "Switch language to English";
    langButton.setAttribute("aria-label", nextLabel);
    langButton.setAttribute("title", nextLabel);
    langButton.setAttribute("aria-pressed", String(en));
    langButton.querySelectorAll("[data-lang-opt]").forEach((opt) => {
      opt.classList.toggle("is-active", opt.dataset.langOpt === currentLang);
    });

    topButton.setAttribute("aria-label", en ? "Back to top" : "返回文章顶部");
    if (skipLink) skipLink.textContent = en ? "Skip to article" : skipZh;
    if (brandTextNode) brandTextNode.textContent = en ? "Lemon Market Notes" : brandZh;
    if (navLink) {
      const href = navLink.getAttribute("href") || "";
      navLink.textContent = en ? (href.includes("archive") ? "Archive" : "Home") : navLinkZh;
    }
    if (tocHeading) tocHeading.textContent = en ? "On This Page" : tocHeadingZh;
    if (qrHeading) qrHeading.textContent = en ? "Follow on WeChat" : qrHeadingZh;
    if (qrPlaceholder) {
      qrPlaceholder.textContent = en
        ? "QR image unavailable. Visit the homepage to follow on WeChat."
        : qrPlaceholderZh;
    }
    for (const item of wechatLinks) {
      item.el.textContent = en ? "Original WeChat Post" : item.zh;
    }
    if (footerInner) {
      footerInner.innerHTML = en ? "© 2026 Lemon Market Notes · WeChat: 东左耳清濛" : footerZh;
    }
    if (langBanner) langBanner.hidden = !en;
  }

  function setLang(next) {
    const normalized = normalizeLang(next);
    if (!normalized) return;
    currentLang = normalized;
    writeStoredLang(currentLang);
    try {
      const url = new URL(location.href);
      if (url.searchParams.has("lang")) {
        if (currentLang === "en") url.searchParams.set("lang", "en");
        else url.searchParams.delete("lang");
        if (url.href !== location.href) history.replaceState(history.state, "", url);
      }
    } catch (_error) {}
    applyArticleShellLang();
  }

  langButton.addEventListener("click", () => setLang(currentLang === "en" ? "zh" : "en"));
  applyArticleShellLang();

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;

  function updateReadingState() {
    frame = 0;
    const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / scrollable));
    progress.style.transform = `scaleX(${ratio})`;
    topButton.classList.toggle("is-visible", window.scrollY > 700);
  }

  window.addEventListener("scroll", () => {
    if (frame) return;
    frame = window.requestAnimationFrame(updateReadingState);
  }, { passive: true });

  topButton.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  });

  const tocLinks = [...document.querySelectorAll('.toc-card a[href^="#"]')];
  const headingMap = new Map();
  for (const link of tocLinks) {
    const id = decodeURIComponent(link.hash.slice(1));
    const heading = document.getElementById(id);
    if (heading) headingMap.set(heading, link);
  }

  if (headingMap.size && "IntersectionObserver" in window) {
    let currentLink = null;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
      if (!visible.length) return;
      const nextLink = headingMap.get(visible[0].target);
      if (!nextLink || nextLink === currentLink) return;
      if (currentLink) currentLink.removeAttribute("aria-current");
      nextLink.setAttribute("aria-current", "true");
      currentLink = nextLink;
    }, { rootMargin: "-18% 0px -68% 0px", threshold: 0 });
    for (const heading of headingMap.keys()) observer.observe(heading);
  }

  updateReadingState();
})();
