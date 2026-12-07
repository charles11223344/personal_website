(() => {
  "use strict";

  const i18n = window.LemonI18n;
  const isEn = () => Boolean(i18n && i18n.isEn());
  const tr = (zh, en) => (isEn() ? en : zh);

  const $ = (id) => document.getElementById(id);
  const page = document.body.dataset.page;
  let index;
  let symbolMap;
  let topicMap;
  let activeSymbol = "";
  let quoteVersion = 0;
  let quoteController;
  let loadingQuote = false;
  let lastQuote;
  let lastQuoteStatusKey = "";
  let snapshot;
  let indexLoadFailed = false;
  let archiveControls = null;
  let archiveRenderFn = null;

  const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const number = (value) => value === null || value === undefined || value === "" ? null : Number.isFinite(Number(value)) ? Number(value) : null;
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
  const money = (value) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  const monthLabel = (value) => {
    const year = value.slice(0, 4);
    const monthNum = Number(value.slice(5, 7));
    return isEn() ? `${MONTHS_EN[monthNum - 1] || value.slice(5, 7)} ${year}` : `${year} 年 ${monthNum} 月`;
  };
  const etToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const SITE_ORIGIN = "https://lemonhouse.app";

  function quoteStatusText(key) {
    const map = {
      live: tr("来源 Yahoo Finance / Worker · 可能延迟", "Source: Yahoo Finance / Worker · may be delayed"),
      refreshing: tr("正在刷新，保留最近报价...", "Refreshing — keeping last quote..."),
      fetching: tr("正在获取报价...", "Fetching quote..."),
      failedWithLast: tr("实时接口暂不可用，保留最近报价", "Live quote unavailable — keeping last quote"),
      failedEmpty: tr("暂无可用报价，可稍后刷新", "No quote available — try refreshing shortly"),
      snapshotRefreshing: tr("每日快照 · 正在尝试刷新", "Daily snapshot · attempting live refresh"),
      snapshotFailed: tr("每日快照 · 实时接口暂不可用", "Daily snapshot · live quote unavailable"),
    };
    return map[key] || key || "";
  }

  function updateSeoMeta({ canonical, title, description, noindex = false }) {
    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      if (!canonicalEl) {
        canonicalEl = document.createElement("link");
        canonicalEl.setAttribute("rel", "canonical");
        document.head.append(canonicalEl);
      }
      canonicalEl.setAttribute("href", canonical);
    } else if (canonicalEl) {
      canonicalEl.remove();
    }
    let robotsEl = document.querySelector('meta[name="robots"][data-dynamic-robots]');
    if (noindex) {
      if (!robotsEl) {
        robotsEl = document.createElement("meta");
        robotsEl.setAttribute("name", "robots");
        robotsEl.setAttribute("data-dynamic-robots", "true");
        document.head.append(robotsEl);
      }
      robotsEl.setAttribute("content", "noindex, follow");
    } else if (robotsEl) {
      robotsEl.remove();
    }
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl && description) descEl.setAttribute("content", description);
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl && canonical) ogUrl.setAttribute("content", canonical);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle && title) ogTitle.setAttribute("content", title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc && description) ogDesc.setAttribute("content", description);
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle && title) twTitle.setAttribute("content", title);
    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc && description) twDesc.setAttribute("content", description);
  }

  async function fetchJson(url, signal) {
    const response = await fetch(url, { cache: "no-store", signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  function option(value, label) {
    const item = document.createElement("option");
    item.value = value;
    item.textContent = label;
    return item;
  }

  function articleRows(articles, groupMonths = true) {
    let previousMonth;
    const cnBadge = isEn() ? '<span class="lang-origin-badge" title="Original Chinese post">CN</span>' : "";
    return articles.map((article) => {
      const month = article.date.slice(0, 7);
      const heading = groupMonths && month !== previousMonth ? `<h2 class="month-heading">${monthLabel(month)}</h2>` : "";
      previousMonth = month;
      const kindLabel = i18n ? i18n.translateKind(article.kind) : article.kind;
      const minutesLabel = isEn() ? `${article.readingMinutes} min` : `${article.readingMinutes} 分钟`;
      return `${heading}<article class="article-row">
        <div class="article-date"><time datetime="${escape(article.date)}">${escape(article.date)}</time><br><span>${minutesLabel}</span></div>
        <div>${article.kind ? `<p class="article-kind">${escape(kindLabel)}${cnBadge}</p>` : ""}<h3><a href="${escape(article.url)}">${escape(article.title)}</a></h3>
          <p class="article-summary">${escape(article.description)}</p>
          <div class="article-topics">${article.topics.map((topic) => `<span>${escape(i18n ? i18n.translateTopic(topic, topicMap.get(topic)) : topicMap.get(topic))}</span>`).join("")}</div>
          <div class="article-symbols">${article.symbols.slice(0, 8).map((symbol) => `<a href="stock.html?symbol=${encodeURIComponent(symbol)}">${escape(symbol)}</a>`).join("")}${article.symbols.length > 8 ? `<span class="muted">+${article.symbols.length - 8}</span>` : ""}</div>
        </div></article>`;
    }).join("");
  }

  function updateUrl(params, replace = false) {
    const current = new URL(location.href);
    const existingLang = current.searchParams.get("lang");
    if (existingLang && !params.has("lang")) params.set("lang", existingLang);
    current.search = params.toString();
    if (current.href !== location.href) history[replace ? "replaceState" : "pushState"]({}, "", current);
  }

  function populateArchiveOptionLabels() {
    if (!index) return;
    const topicSelect = $("topic-filter");
    if (topicSelect) {
      for (const opt of topicSelect.options) {
        if (!opt.value) continue;
        if (topicMap.has(opt.value)) {
          opt.textContent = i18n ? i18n.translateTopic(opt.value, topicMap.get(opt.value)) : topicMap.get(opt.value);
        }
      }
    }
    const monthSelect = $("month-filter");
    if (monthSelect) {
      for (const opt of monthSelect.options) {
        if (!opt.value || !/^\d{4}-\d{2}$/.test(opt.value)) continue;
        opt.textContent = monthLabel(opt.value);
      }
    }
    $("index-meta").textContent = isEn()
      ? `${index.articleCount} articles · Through ${index.latestArticleDate}`
      : `${index.articleCount} 篇文章 · 收录至 ${index.latestArticleDate}`;
    const notice = $("archive-lang-notice");
    if (notice) notice.hidden = !isEn();
  }

  function setupArchive() {
    for (const item of index.symbols) $("symbol-filter").append(option(item.symbol, `${item.symbol} (${item.articleCount})`));
    for (const item of index.topics) $("topic-filter").append(option(item.id, i18n ? i18n.translateTopic(item.id, item.label) : item.label));
    for (const month of [...new Set(index.articles.map((article) => article.date.slice(0, 7)))]) $("month-filter").append(option(month, monthLabel(month)));
    populateArchiveOptionLabels();
    const controls = { q: $("query"), kind: $("kind-filter"), symbol: $("symbol-filter"), topic: $("topic-filter"), month: $("month-filter"), sort: $("sort-filter") };
    archiveControls = controls;

    function render(writeUrl = false, replace = false) {
      const values = Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value]));
      const tokens = values.q.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
      const articles = index.articles.filter((article) => {
        const aliases = article.symbols.flatMap((symbol) => symbolMap.get(symbol)?.aliases || []);
        const haystack = [article.title, article.description, article.searchText, ...(article.tags || []), ...article.symbols, ...aliases].join(" ").toLocaleLowerCase();
        return tokens.every((token) => haystack.includes(token))
          && (!values.kind || article.kind === values.kind)
          && (!values.symbol || article.symbols.includes(values.symbol))
          && (!values.topic || article.topics.includes(values.topic))
          && (!values.month || article.date.startsWith(values.month));
      });
      if (values.sort === "oldest") articles.reverse();
      $("result-count").textContent = isEn()
        ? `${articles.length} / ${index.articleCount} articles`
        : `${articles.length} / ${index.articleCount} 篇文章`;
      $("article-results").innerHTML = articles.length
        ? articleRows(articles)
        : `<div class="empty-state"><strong>${tr("没有匹配的文章", "No matching articles")}</strong><p>${tr("试试其他关键词，或清除筛选。", "Try another keyword or clear your filters.")}</p></div>`;
      $("stock-shortcut").hidden = !values.symbol;
      $("stock-shortcut").href = "stock.html?symbol=" + encodeURIComponent(values.symbol);
      $("stock-shortcut").textContent = isEn() ? `${values.symbol} Stock Page` : `${values.symbol} 股票专题`;
      document.title = (values.symbol ? values.symbol + " · " : "") + tr("文章归档 | Lemon 美股手记", "Article Archive | Lemon Market Notes");
      if (writeUrl) {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(values)) if (value && !(key === "sort" && value === "newest")) params.set(key, value);
        updateUrl(params, replace);
      }
    }
    archiveRenderFn = render;

    function restore() {
      const params = new URLSearchParams(location.search);
      for (const [key, control] of Object.entries(controls)) {
        const value = params.get(key) || (key === "sort" ? "newest" : "");
        control.value = value;
        // Preserve unknown shared filters as a visible empty result, rather than silently broadening it.
        if (control.tagName === "SELECT" && control.value !== value) {
          control.append(option(value, value));
          control.value = value;
        }
      }
      render();
    }

    let inputTimer;
    $("query").addEventListener("input", () => { clearTimeout(inputTimer); inputTimer = setTimeout(() => render(true, true), 180); });
    for (const control of Object.values(controls).filter((control) => control.tagName === "SELECT")) control.addEventListener("change", () => { clearTimeout(inputTimer); render(true); });
    $("archive-filters").addEventListener("submit", (event) => { event.preventDefault(); clearTimeout(inputTimer); render(true); });
    $("archive-filters").addEventListener("reset", (event) => {
      event.preventDefault(); clearTimeout(inputTimer);
      for (const [key, control] of Object.entries(controls)) control.value = key === "sort" ? "newest" : "";
      render(true);
    });
    window.addEventListener("popstate", () => { clearTimeout(inputTimer); restore(); });
    restore();
    $("archive-content").hidden = false;
  }

  function renderEvents(symbol) {
    if (!symbol) return;
    const upcoming = marketCalendarEvents.filter((event) => event.date >= etToday()).sort((a, b) => a.date.localeCompare(b.date));
    const earnings = upcoming.find((event) => event.type === "财报" && (event.symbol === symbol || event.tags.includes(symbol)));
    const macro = upcoming.filter((event) => event.type === "宏观").slice(0, 3);
    const events = [...(earnings ? [earnings] : []), ...macro].sort((a, b) => a.date.localeCompare(b.date));
    const noEarningsNote = earnings ? "" : `<p class="small muted">${tr("日历暂未收录该标的的下一次财报。", "No upcoming earnings date listed for this ticker yet.")}</p>`;
    const noMacroNote = macro.length ? "" : `<p class="small muted">${tr("暂未收录后续宏观事件。", "No upcoming macro events listed yet.")}</p>`;
    $("stock-events").innerHTML = noEarningsNote + events.map((event) => {
      const loc = i18n ? i18n.localizeEvent(event) : event;
      return `<div class="event-row"><time datetime="${escape(event.date)}">${escape(event.date)} / ${escape(loc.type)}</time><h3>${escape(loc.title)}</h3><p>${escape(loc.focus)}</p></div>`;
    }).join("") + noMacroNote;
  }

  function renderLevels(articles, symbol) {
    // Only extract explicitly labelled table columns; never infer levels from prose or ambiguous numbers.
    const article = articles.find((entry) => entry.levels.some((level) => level.symbol === symbol));
    if (!article) {
      $("stock-levels").innerHTML = `<p class="muted">${tr("暂无可明确区分支撑与压力的原文表格记录。", "No structured support/resistance table recorded for this ticker yet.")}</p>`;
      return;
    }
    const level = article.levels.find((entry) => entry.symbol === symbol);
    const supVal = i18n ? i18n.formatLevelText(level.support) : (level.support || "未列出");
    const resVal = i18n ? i18n.formatLevelText(level.resistance) : (level.resistance || "未列出");
    $("stock-levels").innerHTML = `<p class="level-source muted">${tr("原文日期", "Post date")} <time datetime="${article.date}">${article.date}</time></p><dl class="level-grid"><div><dt>${tr("支撑 / 原文数值", "Support / Archived")}</dt><dd>${escape(supVal)}</dd></div><div><dt>${tr("压力 / 原文数值", "Resistance / Archived")}</dt><dd>${escape(resVal)}</dd></div></dl><p class="level-source"><a href="${escape(article.url)}">${escape(article.title)}</a></p>`;
  }

  function validQuote(item) { return item && !item.error && number(item.close) !== null && number(item.close) > 0; }

  function showQuote(item, statusKey) {
    if (!validQuote(item)) return false;
    lastQuote = item;
    if (statusKey) lastQuoteStatusKey = statusKey;
    const close = number(item.close);
    const change = number(item.change);
    const percent = number(item.changePercent);
    const currency = item.currency || "USD";
    $("quote-price").textContent = (symbolMap.get(activeSymbol)?.kind === "index" ? "" : currency === "USD" ? "$" : currency + " ") + money(close);
    $("quote-change").textContent = change === null || percent === null
      ? tr("涨跌数据暂缺", "Change unavailable")
      : `${change > 0 ? "+" : ""}${money(change)} (${percent > 0 ? "+" : ""}${percent.toFixed(2)}%)`;
    $("quote-change").className = change > 0 ? "positive" : change < 0 ? "negative" : "";
    const sessions = isEn()
      ? { pre: "Pre-Market", regular: "Regular Session", post: "After-Hours", closed: "Last Quote" }
      : { pre: "盘前", regular: "常规交易时段", post: "盘后", closed: "最近报价" };
    $("quote-session").removeAttribute("data-i18n");
    $("quote-session").textContent = sessions[item.session] || tr("最近报价", "Last Quote");
    const time = item.quoteTime && new Date(item.quoteTime);
    $("quote-time").textContent = time && Number.isFinite(time.getTime())
      ? `${tr("报价时间", "Quoted")} ` + new Intl.DateTimeFormat(isEn() ? "en-US" : "zh-CN", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(time) + " ET"
      : item.date
        ? `${tr("报价日", "Date")} ` + item.date
        : tr("报价时间未提供", "Quote time unavailable");
    $("quote-status").textContent = quoteStatusText(lastQuoteStatusKey);
    return true;
  }

  async function refreshQuote() {
    if (!activeSymbol || loadingQuote) return;
    const version = quoteVersion;
    const symbol = activeSymbol;
    loadingQuote = true;
    $("refresh-quote").disabled = true;
    lastQuoteStatusKey = lastQuote ? "refreshing" : "fetching";
    $("quote-status").textContent = quoteStatusText(lastQuoteStatusKey);
    const controller = new AbortController();
    quoteController = controller;
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const url = new URL(LEMON_CONFIG.quoteEndpoint);
      url.searchParams.set("symbols", symbol);
      const payload = await fetchJson(url, controller.signal);
      if (version !== quoteVersion) return;
      const item = payload.symbols?.find((entry) => entry.symbol === symbol);
      if (!showQuote(item, "live")) throw new Error("No valid quote");
    } catch {
      if (version !== quoteVersion) return;
      lastQuoteStatusKey = lastQuote ? "failedWithLast" : "failedEmpty";
      $("quote-status").textContent = quoteStatusText(lastQuoteStatusKey);
    } finally {
      clearTimeout(timeout);
      if (version === quoteVersion) {
        loadingQuote = false;
        $("refresh-quote").disabled = false;
      }
    }
  }

  function renderStockStaticContent(stock) {
    document.title = isEn()
      ? `${stock.symbol} Research | Lemon Market Notes`
      : stock.symbol + " 股票专题 | Lemon 美股手记";
    $("stock-title").textContent = stock.symbol;
    $("stock-name").textContent = stock.name;
    const kindSuffix = tr("研究记录", "Research Notes");
    $("stock-kind").textContent = stock.kind === "etf" ? `ETF / ${kindSuffix}` : stock.kind === "index" ? `INDEX / ${kindSuffix}` : `EQUITY / ${kindSuffix}`;
    $("all-articles-link").href = "archive.html?symbol=" + encodeURIComponent(stock.symbol);
    $("featured-symbols").innerHTML = index.featuredSymbols.map((symbol) => `<a href="stock.html?symbol=${symbol}" ${symbol === stock.symbol ? 'aria-current="page"' : ""}>${symbol}</a>`).join("");
    const articles = index.articles.filter((article) => article.symbols.includes(stock.symbol));
    const latestWithLevels = articles.find((entry) => entry.levels.some((level) => level.symbol === stock.symbol));
    const latestLevel = latestWithLevels?.levels.find((entry) => entry.symbol === stock.symbol);
    const levelNote = latestLevel
      ? `，最近记录（${latestWithLevels.date}）支撑 ${latestLevel.support || "—"}、压力 ${latestLevel.resistance || "—"}`
      : "";
    updateSeoMeta({
      canonical: `${SITE_ORIGIN}/stock.html?symbol=${encodeURIComponent(stock.symbol)}`,
      title: document.title,
      description: `${stock.symbol}（${stock.name}）股票研究专题：收录 ${articles.length} 篇 Lemon 清濛市场观察${levelNote}，附行情与事件日历。`,
    });
    $("timeline-count").textContent = isEn()
      ? `${articles.length} ${articles.length === 1 ? "article" : "articles"}`
      : articles.length + " 篇文章";
    const notice = $("stock-lang-notice");
    if (notice) notice.hidden = !isEn() || !articles.length;
    $("stock-timeline").innerHTML = articles.length
      ? articleRows(articles)
      : `<p class="empty-state">${tr("暂无相关文章。", "No related articles yet.")}</p>`;
    renderLevels(articles, stock.symbol);
    renderEvents(stock.symbol);
  }

  function renderStock() {
    const requested = (new URLSearchParams(location.search).get("symbol") || "NVDA").toUpperCase();
    quoteVersion += 1;
    quoteController?.abort();
    activeSymbol = "";
    loadingQuote = false;
    lastQuote = null;
    lastQuoteStatusKey = "";
    const stock = symbolMap.get(requested);
    $("stock-content").hidden = !stock;
    $("page-status").hidden = Boolean(stock);
    $("stock-picker").value = stock ? stock.symbol : "";
    if (!stock) {
      $("page-status").removeAttribute("data-i18n");
      $("page-status").textContent = isEn()
        ? `Ticker ${requested.slice(0, 30)} is not tracked yet — please choose a listed stock.`
        : `暂未收录标的 ${requested.slice(0, 30)}，请选择已有股票。`;
      document.title = tr("股票专题 | Lemon 美股手记", "Stock Research | Lemon Market Notes");
      updateSeoMeta({
        canonical: null,
        noindex: true,
        title: document.title,
        description: "Lemon 美股手记个股研究专题：汇总核心美股标的的历史文章、原文支撑压力技术位、最新行情与事件日历。",
      });
      return;
    }
    activeSymbol = stock.symbol;
    renderStockStaticContent(stock);
    $("quote-price").textContent = "--";
    $("quote-change").textContent = "--";
    $("quote-change").className = "";
    $("quote-time").textContent = tr("报价时间 --", "Quoted --");
    $("quote-session").removeAttribute("data-i18n");
    $("quote-session").textContent = tr("行情", "Quote");
    $("refresh-quote").disabled = false;
    const saved = snapshot?.symbols?.find((item) => item.symbol === stock.symbol);
    showQuote(saved, "snapshotRefreshing");
    refreshQuote();
  }

  function refreshStockLanguage() {
    const picker = $("stock-picker");
    if (picker && picker.options.length && picker.options[0].value === "") {
      picker.options[0].textContent = tr("选择股票", "Choose ticker");
    }
    if (!activeSymbol) {
      const requested = (new URLSearchParams(location.search).get("symbol") || "NVDA").toUpperCase();
      if (symbolMap && !symbolMap.get(requested)) {
        $("page-status").textContent = isEn()
          ? `Ticker ${requested.slice(0, 30)} is not tracked yet — please choose a listed stock.`
          : `暂未收录标的 ${requested.slice(0, 30)}，请选择已有股票。`;
        document.title = tr("股票专题 | Lemon 美股手记", "Stock Research | Lemon Market Notes");
      }
      return;
    }
    const stock = symbolMap.get(activeSymbol);
    if (stock) renderStockStaticContent(stock);
    if (lastQuote) {
      showQuote(lastQuote, lastQuoteStatusKey);
    } else {
      $("quote-session").textContent = tr("行情", "Quote");
      $("quote-time").textContent = tr("报价时间 --", "Quoted --");
      if (lastQuoteStatusKey) $("quote-status").textContent = quoteStatusText(lastQuoteStatusKey);
    }
  }

  function renderIndexError() {
    indexLoadFailed = true;
    $("page-status").hidden = false;
    $("page-status").removeAttribute("data-i18n");
    $("page-status").replaceChildren(document.createTextNode(tr("文章索引暂时无法读取。", "Unable to load the article index right now.")));
    const retry = document.createElement("button");
    retry.textContent = tr("重新加载", "Reload");
    retry.addEventListener("click", () => location.reload());
    $("page-status").append(retry);
  }

  async function setupStock() {
    $("stock-picker").replaceChildren(option("", tr("选择股票", "Choose ticker")), ...index.symbols.map((item) => option(item.symbol, `${item.symbol} / ${item.name}`)));
    $("stock-picker").disabled = false;
    $("stock-picker").addEventListener("change", () => {
      if (!$("stock-picker").value) return;
      updateUrl(new URLSearchParams({ symbol: $("stock-picker").value }));
      renderStock();
    });
    $("refresh-quote").addEventListener("click", refreshQuote);
    window.addEventListener("popstate", renderStock);
    renderStock();
    fetchJson("data/stocks.json", AbortSignal.timeout(7000)).then((payload) => {
      snapshot = payload;
      if (!lastQuote && activeSymbol) showQuote(snapshot.symbols?.find((item) => item.symbol === activeSymbol), loadingQuote ? "snapshotRefreshing" : "snapshotFailed");
    }).catch(() => {});
    setInterval(() => { if (!document.hidden) refreshQuote(); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { renderEvents(activeSymbol); refreshQuote(); } });
  }

  window.addEventListener("lemon:langchange", () => {
    if (indexLoadFailed) {
      renderIndexError();
      return;
    }
    if (!index) return;
    if (page === "archive") {
      populateArchiveOptionLabels();
      if (archiveRenderFn && archiveControls) archiveRenderFn(false);
    } else {
      refreshStockLanguage();
    }
  });

  async function init() {
    try {
      index = await fetchJson("data/research.json", AbortSignal.timeout(10000));
      if (index.schemaVersion !== 1 || !Array.isArray(index.articles) || !Array.isArray(index.symbols)) throw new Error("Invalid index");
      symbolMap = new Map(index.symbols.map((item) => [item.symbol, item]));
      topicMap = new Map(index.topics.map((item) => [item.id, item.label]));
      $("page-status").hidden = true;
      if (page === "archive") setupArchive();
      else await setupStock();
    } catch {
      renderIndexError();
    }
  }

  init();
})();
