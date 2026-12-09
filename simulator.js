(() => {
  "use strict";

  const engine = window.LemonSimEngine;
  const i18n = window.LemonI18n;
  if (!engine) return;

  const isEn = () => Boolean(i18n && i18n.isEn());
  const tr = (zh, en) => (isEn() ? en : zh);
  const $ = (id) => document.getElementById(id);

  const COLORS = {
    1: { stroke: "#6bdcff", soft: "rgba(107, 220, 255, 0.14)", mid: "rgba(107, 220, 255, 0.28)" },
    2: { stroke: "#f6d34a", soft: "rgba(246, 211, 74, 0.14)", mid: "rgba(246, 211, 74, 0.28)" },
    3: { stroke: "#ff8298", soft: "rgba(255, 130, 152, 0.15)", mid: "rgba(255, 130, 152, 0.30)" },
  };

  const state = {
    preset: "qqq",
    symbol: "QQQ",
    customTickers: null,
    isCuratedSymbol: true,
    initialCapital: 10000,
    monthlyContribution: 0,
    years: 10,
    annualReturn: 0.13,
    annualVol: 0.23,
    riskFreeRate: 0.045,
    baseExpense: 0.002,
    leveragedExpense: 0.0095,
    paths: 500,
    seed: 20261207,
    paradoxLev: 3,
    compareScale: "log",
    stressId: "chop",
  };

  const stockSnapshots = new Map();
  const researchSymbols = new Map();
  let lastResult = null;
  let lastHoverYear = null;
  let toastTimer = 0;

  function showToast(msg) {
    const el = $("sim-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  function fmtMoney(value) {
    if (!Number.isFinite(value)) return "--";
    if (value >= 1e9) return "$" + (value / 1e9).toFixed(2) + "B";
    if (value >= 1e6) return "$" + (value / 1e6).toFixed(2) + "M";
    if (value >= 100000) return "$" + (value / 1e3).toFixed(0) + "K";
    if (value >= 10000) return "$" + Math.round(value).toLocaleString("en-US");
    if (value >= 100) return "$" + Math.round(value).toLocaleString("en-US");
    return "$" + value.toFixed(2);
  }

  function fmtMoneyAxis(value) {
    if (!Number.isFinite(value)) return "";
    if (value >= 1e9) return "$" + (value / 1e9).toFixed(1) + "B";
    if (value >= 1e6) return "$" + (value / 1e6).toFixed(1) + "M";
    if (value >= 1e3) return "$" + (value / 1e3).toFixed(value >= 1e4 ? 0 : 1) + "K";
    return "$" + Math.round(value);
  }

  function fmtPct(value, decimals = 1, signed = false) {
    if (!Number.isFinite(value)) return "--";
    const pct = value * 100;
    const sign = signed && pct > 0 ? "+" : "";
    return `${sign}${pct.toFixed(decimals)}%`;
  }

  const PRESET_TO_SYMBOL = { qqq: "QQQ", spy: "SPY", soxl: "SOXX", single: "", chop: "" };
  const SYMBOL_TO_PRESET = { QQQ: "qqq", SPY: "spy", SOXL: "soxl", SOXX: "soxl" };

  function tickerLabel(lev) {
    if (state.customTickers && state.customTickers[lev]) {
      return `${lev}x · ${state.customTickers[lev]}`;
    }
    const preset = engine.PRESETS[state.preset];
    if (preset && preset.tickers[lev]) {
      return `${lev}x · ${preset.tickers[lev]}`;
    }
    if (state.symbol) {
      return `${lev}x · ${state.symbol}`;
    }
    return `${lev}x`;
  }

  function applyPreset(id) {
    const preset = engine.PRESETS[id];
    if (!preset) return;
    state.preset = id;
    state.symbol = PRESET_TO_SYMBOL[id] || "";
    state.customTickers = null;
    state.isCuratedSymbol = true;
    state.initialCapital = preset.initialCapital;
    state.monthlyContribution = preset.monthlyContribution;
    state.years = preset.years;
    state.annualReturn = preset.annualReturn;
    state.annualVol = preset.annualVol;
    state.riskFreeRate = preset.riskFreeRate;
    state.baseExpense = preset.baseExpense;
    state.leveragedExpense = preset.leveragedExpense;
    const input = $("custom-ticker-input");
    if (input) input.value = "";
    syncInputsFromState();
    runAndRender();
  }

  function applySymbol(rawSymbol, options) {
    const settings = options || {};
    const profile = engine.buildTickerProfile(rawSymbol);
    if (!profile) {
      if (!settings.silent) {
        showToast(tr("请输入有效的美股代码（如 NVDA、ORCL、BE）", "Enter a valid ticker symbol (e.g. NVDA, ORCL, BE)"));
      }
      return false;
    }
    const matchedPreset = SYMBOL_TO_PRESET[profile.symbol];
    state.preset = matchedPreset || "";
    state.symbol = profile.symbol === "SOXL" ? "SOXX" : profile.symbol;
    state.customTickers = profile.tickers;
    state.isCuratedSymbol = profile.isCurated;
    if (!settings.keepNumbers) {
      state.years = profile.years;
      state.annualReturn = profile.annualReturn;
      state.annualVol = profile.annualVol;
      state.riskFreeRate = profile.riskFreeRate;
      state.baseExpense = profile.baseExpense;
      state.leveragedExpense = profile.leveragedExpense;
    }
    const input = $("custom-ticker-input");
    if (input) {
      const hasQuickPill = Boolean(document.querySelector(`[data-symbol="${profile.symbol}"]`)) || Boolean(matchedPreset);
      input.value = hasQuickPill ? "" : profile.symbol;
    }
    syncInputsFromState();
    if (!settings.skipRender) runAndRender();
    return true;
  }

  function renderTickerContext() {
    const box = $("ticker-context");
    if (!box) return;
    const sym = state.symbol;
    if (!sym) {
      box.hidden = true;
      return;
    }
    const snap = stockSnapshots.get(sym);
    const resMeta = researchSymbols.get(sym);
    const profile = engine.STOCK_PROFILES[sym];
    const displayName = (snap && snap.name) || (resMeta && resMeta.name) || (profile && profile.name) || "";

    $("ticker-ctx-symbol").textContent = sym;
    $("ticker-ctx-name").textContent = displayName && displayName !== sym ? displayName : "";

    const quoteEl = $("ticker-ctx-quote");
    const rvBtn = $("btn-apply-rv20");
    let rv20 = null;
    if (snap && Number.isFinite(Number(snap.close))) {
      const chg = Number(snap.changePercent);
      const chgText = Number.isFinite(chg) ? ` (${chg > 0 ? "+" : ""}${chg.toFixed(2)}%)` : "";
      rv20 = engine.computeRealizedVol(snap.history);
      const rvText = rv20 !== null ? ` · RV20 ${(rv20 * 100).toFixed(1)}%` : "";
      quoteEl.textContent = `$${Number(snap.close).toFixed(2)}${chgText}${rvText}`;
      quoteEl.hidden = false;
    } else {
      quoteEl.textContent = "";
      quoteEl.hidden = true;
    }

    if (rv20 !== null && rv20 > 0) {
      const clampedPct = Math.min(120, Math.max(1, Math.round(rv20 * 100)));
      rvBtn.dataset.rvPct = String(clampedPct);
      rvBtn.textContent = isEn()
        ? `Use 20D Vol (${clampedPct}%${rv20 * 100 > 120 ? " cap" : ""})`
        : `套用 20D 波动 (${clampedPct}%${rv20 * 100 > 120 ? " 上限" : ""})`;
      rvBtn.hidden = false;
    } else {
      rvBtn.hidden = true;
    }

    $("ticker-ctx-note").textContent = state.isCuratedSymbol
      ? tr("默认使用长期参考假设，可随时拖动滑块自定义", "Loaded long-run illustrative assumptions — adjust sliders anytime")
      : tr("自定义标的（默认 μ 12% / σ 38%，请按个股特性微调滑块）", "Custom ticker (default μ 12% / σ 38% — tune sliders as needed)");

    const link = $("ticker-research-link");
    if (resMeta && sym !== "SPX") {
      link.href = "stock.html?symbol=" + encodeURIComponent(sym);
      link.textContent = isEn()
        ? `${sym} Notes (${resMeta.articleCount}) →`
        : `${sym} 历史复盘（${resMeta.articleCount}篇）→`;
      link.hidden = false;
    } else {
      link.hidden = true;
    }

    box.hidden = false;
  }

  function populateTickerDatalist() {
    const list = $("sim-ticker-list");
    if (!list) return;
    const seen = new Map();
    for (const [sym, snap] of stockSnapshots.entries()) {
      if (sym !== "SPX") seen.set(sym, snap.name || sym);
    }
    for (const [sym, item] of Object.entries(engine.STOCK_PROFILES)) {
      if (!seen.has(sym)) seen.set(sym, item.name || sym);
    }
    for (const [sym, item] of researchSymbols.entries()) {
      if (sym !== "SPX" && !seen.has(sym)) seen.set(sym, item.name || sym);
    }
    list.replaceChildren(
      ...[...seen.entries()].map(([sym, name]) => {
        const opt = document.createElement("option");
        opt.value = sym;
        if (name && name !== sym) opt.label = `${sym} · ${name}`;
        return opt;
      }),
    );
  }

  function loadTickerMetadata() {
    populateTickerDatalist();
    fetch("data/stocks.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (!payload || !Array.isArray(payload.symbols)) return;
        for (const item of payload.symbols) {
          if (item && item.symbol) stockSnapshots.set(item.symbol.toUpperCase(), item);
        }
        populateTickerDatalist();
        renderTickerContext();
      })
      .catch(() => {});

    fetch("data/research.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (!payload || !Array.isArray(payload.symbols)) return;
        for (const item of payload.symbols) {
          if (item && item.symbol) researchSymbols.set(item.symbol.toUpperCase(), item);
        }
        populateTickerDatalist();
        renderTickerContext();
      })
      .catch(() => {});
  }

  function hydrateFromUrl() {
    const params = new URLSearchParams(location.search);
    const presetId = params.get("preset");
    const urlSymbol = params.get("symbol");
    if (presetId && engine.PRESETS[presetId]) {
      const p = engine.PRESETS[presetId];
      state.preset = presetId;
      state.symbol = PRESET_TO_SYMBOL[presetId] || "";
      state.customTickers = null;
      state.isCuratedSymbol = true;
      state.initialCapital = p.initialCapital;
      state.monthlyContribution = p.monthlyContribution;
      state.years = p.years;
      state.annualReturn = p.annualReturn;
      state.annualVol = p.annualVol;
      state.riskFreeRate = p.riskFreeRate;
      state.baseExpense = p.baseExpense;
      state.leveragedExpense = p.leveragedExpense;
    } else if (urlSymbol) {
      applySymbol(urlSymbol, { silent: true, skipRender: true });
    }
    const readNum = (key, scale, assign) => {
      const raw = params.get(key);
      if (raw !== null && raw !== "" && Number.isFinite(Number(raw))) {
        assign(Number(raw) * scale);
      }
    };
    readNum("cap", 1, (v) => { state.initialCapital = v; });
    readNum("dca", 1, (v) => { state.monthlyContribution = v; });
    readNum("years", 1, (v) => { state.years = Math.round(v); });
    readNum("ret", 0.01, (v) => { state.annualReturn = v; });
    readNum("vol", 0.01, (v) => { state.annualVol = v; });
    readNum("rf", 0.01, (v) => { state.riskFreeRate = v; });
    readNum("f1", 0.01, (v) => { state.baseExpense = v; });
    readNum("fl", 0.01, (v) => { state.leveragedExpense = v; });
    readNum("paths", 1, (v) => { state.paths = Math.round(v); });
    readNum("seed", 1, (v) => { state.seed = Math.round(v); });
    const lev = Number(params.get("lev"));
    if (lev === 1 || lev === 2 || lev === 3) state.paradoxLev = lev;
    const scale = params.get("scale");
    if (scale === "log" || scale === "linear") state.compareScale = scale;
    const stress = params.get("stress");
    if (["chop", "vcrash", "bear", "bull"].includes(stress)) state.stressId = stress;

    const norm = engine.normalizeParams(state);
    Object.assign(state, norm);

    if (params.has("dca") || params.has("f1") || params.has("fl") || params.has("paths")) {
      const adv = document.querySelector(".sim-advanced");
      if (adv) adv.open = true;
    }
  }

  function buildShareUrl() {
    const url = new URL(location.origin + location.pathname);
    if (state.preset) url.searchParams.set("preset", state.preset);
    else if (state.symbol) url.searchParams.set("symbol", state.symbol);
    url.searchParams.set("cap", String(Math.round(state.initialCapital)));
    if (state.monthlyContribution > 0) url.searchParams.set("dca", String(Math.round(state.monthlyContribution)));
    url.searchParams.set("years", String(state.years));
    url.searchParams.set("ret", (state.annualReturn * 100).toFixed(1));
    url.searchParams.set("vol", (state.annualVol * 100).toFixed(0));
    url.searchParams.set("rf", (state.riskFreeRate * 100).toFixed(2));
    url.searchParams.set("lev", String(state.paradoxLev));
    url.searchParams.set("seed", String(state.seed));
    if (isEn()) url.searchParams.set("lang", "en");
    return url.toString();
  }

  function syncOutputs() {
    $("out-capital").textContent = "$" + Math.round(state.initialCapital).toLocaleString("en-US");
    $("out-years").textContent = isEn() ? `${state.years} ${state.years === 1 ? "yr" : "yrs"}` : `${state.years} 年`;
    $("out-return").textContent = fmtPct(state.annualReturn, 1);
    $("out-vol").textContent = fmtPct(state.annualVol, 1);
    $("out-rf").textContent = fmtPct(state.riskFreeRate, 2);
    $("out-dca").textContent = "$" + Math.round(state.monthlyContribution).toLocaleString("en-US");
    $("out-fee-base").textContent = fmtPct(state.baseExpense, 2);
    $("out-fee-lev").textContent = fmtPct(state.leveragedExpense, 2);
    $("out-paths").textContent = String(state.paths);

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.preset === state.preset));
    });
    document.querySelectorAll("[data-symbol]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.symbol === state.symbol && !state.preset));
    });
    document.querySelectorAll("[data-paradox-lev]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.paradoxLev) === state.paradoxLev));
    });
    document.querySelectorAll("[data-scale]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.scale === state.compareScale));
    });
    document.querySelectorAll("[data-stress]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.stress === state.stressId));
    });
  }

  function syncInputsFromState() {
    $("input-capital").value = String(Math.round(state.initialCapital));
    $("input-years").value = String(state.years);
    $("input-return").value = (state.annualReturn * 100).toFixed(1);
    $("input-vol").value = (state.annualVol * 100).toFixed(0);
    $("input-rf").value = (state.riskFreeRate * 100).toFixed(2);
    $("input-dca").value = String(Math.round(state.monthlyContribution));
    $("input-fee-base").value = (state.baseExpense * 100).toFixed(2);
    $("input-fee-lev").value = (state.leveragedExpense * 100).toFixed(2);
    $("input-paths").value = String(state.paths);
    syncOutputs();
  }

  function renderVerdictAndKpis(res) {
    const lStar = res.optimalLeverage;
    const d3 = res.summary[3].drift;
    const totalDrag3 = d3.totalVolDrag + d3.borrowingDrag + d3.feeDrag;
    const s1 = res.summary[1];
    const s3 = res.summary[3];
    const fan = res.yearlyFans[state.paradoxLev];
    const firstY = fan[0];
    const lastY = fan[fan.length - 1];

    // Verdict tone
    const verdictEl = $("sim-verdict");
    verdictEl.className = "sim-verdict";
    const lStarText = !Number.isFinite(lStar) ? ">4x" : lStar.toFixed(2) + "x";

    if (d3.medianCagr < 0 || s3.probUnderperform1x >= 0.55) {
      verdictEl.classList.add("tone-danger");
      $("verdict-badge").textContent = tr("高损耗警示", "HIGH DRAG");
      $("verdict-title").textContent = isEn()
        ? `3x exceeds optimal leverage (${lStarText}) — variance drag dominates`
        : `当前参数下 3x 已明显超过最优杠杆（${lStarText}），波动耗损占主导`;
      $("verdict-body").textContent = isEn()
        ? `At ${fmtPct(state.annualVol, 0)} volatility and ${fmtPct(state.riskFreeRate, 2)} financing rate, 3x incurs ${fmtPct(totalDrag3, 1)}/yr in combined drag. Over ${state.years} yrs, 3x trails 1x in ${fmtPct(s3.probUnderperform1x, 0)} of paired paths with a median max drawdown of ${fmtPct(-s3.medianMaxDrawdown, 0)}.`
        : `在 ${fmtPct(state.annualVol, 0)} 波动率与 ${fmtPct(state.riskFreeRate, 2)} 融资利率下，3x 每年隐性损耗高达 ${fmtPct(totalDrag3, 1)}。${state.years} 年模拟中，3x 有 ${fmtPct(s3.probUnderperform1x, 0)} 的路径跑输 1x，中位最大回撤达 ${fmtPct(-s3.medianMaxDrawdown, 0)}。`;
    } else if (lStar >= 2.2 && s3.p50 > s1.p50) {
      verdictEl.classList.add("tone-ok");
      $("verdict-badge").textContent = tr("顺风复利区", "TREND FAVORABLE");
      $("verdict-title").textContent = isEn()
        ? `Trend outpaces drag — optimal leverage sits at ${lStarText}`
        : `收益假设强于波动耗损 — 理论最优杠杆约 ${lStarText}`;
      $("verdict-body").textContent = isEn()
        ? `Median 3x wealth (${fmtMoney(s3.p50)}) exceeds 1x (${fmtMoney(s1.p50)}), yet dispersion and drawdown stay severe (median max drawdown ${fmtPct(-s3.medianMaxDrawdown, 0)}, P10–P90 spans ${fmtMoney(s3.p10)} to ${fmtMoney(s3.p90)}).`
        : `3x 中位数终值（${fmtMoney(s3.p50)}）高于 1x（${fmtMoney(s1.p50)}），但并不代表风险小：3x 中位最大回撤仍达 ${fmtPct(-s3.medianMaxDrawdown, 0)}，P10–P90 终值横跨 ${fmtMoney(s3.p10)} 至 ${fmtMoney(s3.p90)}。`;
    } else {
      $("verdict-badge").textContent = tr("右偏高波区", "SKEWED RISK");
      $("verdict-title").textContent = isEn()
        ? `Optimal leverage is ${lStarText} — watch the gap between Mean and Median`
        : `理论最优杠杆约 ${lStarText} — 警惕“均值虚高、中位数承压”`;
      $("verdict-body").textContent = isEn()
        ? `For 3x over ${state.years} yrs, arithmetic mean (${fmtMoney(s3.meanWealth)}) sits above median (${fmtMoney(s3.p50)}) due to extreme outlier rallies, while ${fmtPct(s3.probUnderperform1x, 0)} of paired paths finish behind 1x.`
        : `${state.years} 年后 3x 算术均值（${fmtMoney(s3.meanWealth)}）显著高于中位数（${fmtMoney(s3.p50)}），因为少数极端牛市路径拉高了平均值；仍有 ${fmtPct(s3.probUnderperform1x, 0)} 的路径跑输 1x。`;
    }

    // KPIs
    const kpiKelly = $("kpi-kelly");
    kpiKelly.textContent = !Number.isFinite(lStar) ? "∞" : `${Math.max(-2, lStar).toFixed(2)}x`;
    kpiKelly.className = lStar >= 2 ? "is-green" : lStar >= 1 ? "is-lemon" : "is-rose";
    $("kpi-kelly-sub").textContent = lStar < 1
      ? tr("低于 1x（风险溢价偏低）", "Below 1x (thin risk premium)")
      : tr(`理论峰值 L* = (μ − rf) / σ²`, `Peak L* = (μ − rf) / σ²`);

    $("kpi-drag").textContent = `-${(totalDrag3 * 100).toFixed(1)}%/yr`;
    $("kpi-drag-sub").textContent = isEn()
      ? `Vol ${(d3.totalVolDrag * 100).toFixed(1)}% · Borrow ${(d3.borrowingDrag * 100).toFixed(1)}% · Fee ${(d3.feeDrag * 100).toFixed(2)}%`
      : `波动 ${(d3.totalVolDrag * 100).toFixed(1)}% · 融资 ${(d3.borrowingDrag * 100).toFixed(1)}% · 费率 ${(d3.feeDrag * 100).toFixed(2)}%`;

    const cagrRatio = firstY.cagrStd > 1e-6 ? (1 - lastY.cagrStd / firstY.cagrStd) * 100 : 0;
    $("kpi-cagr-shift").textContent = state.years === 1 ? "0%" : `↓ ${Math.max(0, cagrRatio).toFixed(0)}%`;
    $("kpi-cagr-sub").textContent = isEn()
      ? `${state.paradoxLev}x SD: ${fmtPct(firstY.cagrStd, 1)} → ${fmtPct(lastY.cagrStd, 1)}`
      : `${state.paradoxLev}x 标准差：${fmtPct(firstY.cagrStd, 1)} → ${fmtPct(lastY.cagrStd, 1)}`;

    const wealthMult = firstY.wealthStd > 1e-6 ? lastY.wealthStd / firstY.wealthStd : 1;
    $("kpi-wealth-shift").textContent = state.years === 1 ? "1.0×" : `${wealthMult >= 100 ? wealthMult.toFixed(0) : wealthMult.toFixed(1)}×`;
    $("kpi-wealth-sub").textContent = isEn()
      ? `${state.paradoxLev}x SD: ${fmtMoney(firstY.wealthStd)} → ${fmtMoney(lastY.wealthStd)}`
      : `${state.paradoxLev}x 标准差：${fmtMoney(firstY.wealthStd)} → ${fmtMoney(lastY.wealthStd)}`;

    $("sim-seed-note").textContent = isEn()
      ? `SEED ${res.params.seed} · ${res.stepsPerYear} steps/yr · ${res.params.paths} paired paths · Total invested ${fmtMoney(res.totalContributed)}`
      : `随机种子 ${res.params.seed} · 每年 ${res.stepsPerYear} 步再平衡 · ${res.params.paths} 条同源路径 · 累计投入 ${fmtMoney(res.totalContributed)}`;
  }

  function buildAreaPath(xs, ysTop, ysBot) {
    if (!xs.length) return "";
    let d = `M ${xs[0].toFixed(1)},${ysTop[0].toFixed(1)}`;
    for (let i = 1; i < xs.length; i += 1) d += ` L ${xs[i].toFixed(1)},${ysTop[i].toFixed(1)}`;
    for (let i = xs.length - 1; i >= 0; i -= 1) d += ` L ${xs[i].toFixed(1)},${ysBot[i].toFixed(1)}`;
    return d + " Z";
  }

  function buildLinePath(xs, ys) {
    if (!xs.length) return "";
    let d = `M ${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;
    for (let i = 1; i < xs.length; i += 1) d += ` L ${xs[i].toFixed(1)},${ys[i].toFixed(1)}`;
    return d;
  }

  function renderParadoxCharts(res) {
    const lev = state.paradoxLev;
    const fan = res.yearlyFans[lev];
    const col = COLORS[lev];
    $("swatch-p90").style.background = col.soft;
    $("swatch-p90").style.border = `1px solid ${col.stroke}`;
    $("swatch-p75").style.background = col.mid;
    $("swatch-p50").style.background = col.stroke;

    const first = fan[0];
    const last = fan[fan.length - 1];
    const cagrDrop = first.cagrStd > 1e-6 ? Math.max(0, (1 - last.cagrStd / first.cagrStd) * 100) : 0;
    const wMult = first.wealthStd > 1e-6 ? last.wealthStd / first.wealthStd : 1;
    $("pill-cagr-cone").textContent = isEn() ? `SD −${cagrDrop.toFixed(0)}%` : `标准差 −${cagrDrop.toFixed(0)}%`;
    $("pill-wealth-cone").textContent = isEn()
      ? `SD ×${wMult >= 100 ? wMult.toFixed(0) : wMult.toFixed(1)}`
      : `标准差 ×${wMult >= 100 ? wMult.toFixed(0) : wMult.toFixed(1)}`;

    const W = 420;
    const H = 235;
    const pad = { top: 16, right: 16, bottom: 28, left: 50 };
    const pw = W - pad.left - pad.right;
    const ph = H - pad.top - pad.bottom;
    const xOfIdx = (i) => (fan.length === 1 ? pad.left + pw / 2 : pad.left + (i / (fan.length - 1)) * pw);
    const xs = fan.map((_, i) => xOfIdx(i));

    // Left chart: CAGR cone
    const allCagr = fan.flatMap((d) => [d.cagrP10, d.cagrP90, 0]);
    let cMin = Math.min(...allCagr);
    let cMax = Math.max(...allCagr);
    if (cMax - cMin < 0.1) { cMin -= 0.05; cMax += 0.05; }
    const cPad = (cMax - cMin) * 0.12;
    cMin = Math.max(-1.05, cMin - cPad);
    cMax += cPad;
    const yCagr = (v) => pad.top + ((cMax - v) / (cMax - cMin)) * ph;

    let cGrid = "";
    for (let g = 0; g <= 4; g += 1) {
      const val = cMin + ((cMax - cMin) * g) / 4;
      const y = yCagr(val);
      cGrid += `<line class="grid-line" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" />`;
      cGrid += `<text class="axis-text" x="${pad.left - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmtPct(val, 0)}</text>`;
    }
    const zeroY = yCagr(0);
    if (zeroY >= pad.top && zeroY <= H - pad.bottom) {
      cGrid += `<line class="zero-line" x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${W - pad.right}" y2="${zeroY.toFixed(1)}" />`;
    }

    let xTicks = "";
    const tickCount = Math.min(5, fan.length);
    const seen = new Set();
    for (let t = 0; t < tickCount; t += 1) {
      const idx = tickCount === 1 ? 0 : Math.round((t * (fan.length - 1)) / (tickCount - 1));
      if (seen.has(idx)) continue;
      seen.add(idx);
      const yr = fan[idx].year;
      xTicks += `<text class="axis-text" x="${xs[idx].toFixed(1)}" y="${H - 8}" text-anchor="middle">${isEn() ? `Y${yr}` : `第${yr}年`}</text>`;
    }

    const hoverIdx = lastHoverYear !== null ? Math.min(fan.length - 1, Math.max(0, lastHoverYear - 1)) : fan.length - 1;
    const hx = xs[hoverIdx];
    const hd = fan[hoverIdx];

    const cagrSvg = $("svg-cagr-cone");
    cagrSvg.innerHTML =
      cGrid +
      xTicks +
      `<path d="${buildAreaPath(xs, fan.map((d) => yCagr(d.cagrP90)), fan.map((d) => yCagr(d.cagrP10)))}" fill="${col.soft}" />` +
      `<path d="${buildAreaPath(xs, fan.map((d) => yCagr(d.cagrP75)), fan.map((d) => yCagr(d.cagrP25)))}" fill="${col.mid}" />` +
      `<path d="${buildLinePath(xs, fan.map((d) => yCagr(d.cagrP50)))}" fill="none" stroke="${col.stroke}" stroke-width="2.4" stroke-linejoin="round" />` +
      `<line x1="${hx.toFixed(1)}" y1="${pad.top}" x2="${hx.toFixed(1)}" y2="${H - pad.bottom}" stroke="rgba(255,255,255,0.28)" stroke-dasharray="2 3" />` +
      `<circle cx="${hx.toFixed(1)}" cy="${yCagr(hd.cagrP50).toFixed(1)}" r="4" fill="${col.stroke}" stroke="#06090f" stroke-width="1.5" />` +
      `<rect data-hover-zone="cagr" x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="transparent" style="cursor:crosshair" />`;

    // Right chart: Terminal Wealth fan
    const wMaxRaw = Math.max(...fan.map((d) => Math.max(d.wealthP90, d.invested)), state.initialCapital * 1.2);
    const wMax = wMaxRaw * 1.08;
    const yWealth = (v) => pad.top + ((wMax - Math.max(0, v)) / wMax) * ph;

    let wGrid = "";
    for (let g = 0; g <= 4; g += 1) {
      const val = (wMax * g) / 4;
      const y = yWealth(val);
      wGrid += `<line class="grid-line" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" />`;
      wGrid += `<text class="axis-text" x="${pad.left - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmtMoneyAxis(val)}</text>`;
    }

    const wealthSvg = $("svg-wealth-cone");
    wealthSvg.innerHTML =
      wGrid +
      xTicks +
      `<path d="${buildAreaPath(xs, fan.map((d) => yWealth(d.wealthP90)), fan.map((d) => yWealth(d.wealthP10)))}" fill="${col.soft}" />` +
      `<path d="${buildAreaPath(xs, fan.map((d) => yWealth(d.wealthP75)), fan.map((d) => yWealth(d.wealthP25)))}" fill="${col.mid}" />` +
      `<path d="${buildLinePath(xs, fan.map((d) => yWealth(d.invested)))}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.3" stroke-dasharray="4 3" />` +
      `<path d="${buildLinePath(xs, fan.map((d) => yWealth(d.wealthP50)))}" fill="none" stroke="${col.stroke}" stroke-width="2.4" stroke-linejoin="round" />` +
      `<line x1="${hx.toFixed(1)}" y1="${pad.top}" x2="${hx.toFixed(1)}" y2="${H - pad.bottom}" stroke="rgba(255,255,255,0.28)" stroke-dasharray="2 3" />` +
      `<circle cx="${hx.toFixed(1)}" cy="${yWealth(hd.wealthP50).toFixed(1)}" r="4" fill="${col.stroke}" stroke="#06090f" stroke-width="1.5" />` +
      `<rect data-hover-zone="wealth" x="${pad.left}" y="${pad.top}" width="${pw}" height="${ph}" fill="transparent" style="cursor:crosshair" />`;

    const yrTag = isEn() ? `Y${hd.year}` : `第 ${hd.year} 年`;
    $("readout-cagr").textContent = `${yrTag} · P10 ${fmtPct(hd.cagrP10, 1, true)} · P50 ${fmtPct(hd.cagrP50, 1, true)} · P90 ${fmtPct(hd.cagrP90, 1, true)}`;
    $("readout-wealth").textContent = `${yrTag} · P10 ${fmtMoney(hd.wealthP10)} · P50 ${fmtMoney(hd.wealthP50)} · P90 ${fmtMoney(hd.wealthP90)}`;

    const bindHover = (svg) => {
      const zone = svg.querySelector("[data-hover-zone]");
      if (!zone) return;
      zone.addEventListener("pointermove", (event) => {
        const rect = zone.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        const nextYear = Math.round(ratio * (fan.length - 1)) + 1;
        if (nextYear !== lastHoverYear) {
          lastHoverYear = nextYear;
          renderParadoxCharts(res);
        }
      });
    };
    bindHover(cagrSvg);
    bindHover(wealthSvg);
  }

  function renderComparison(res) {
    const svg = $("svg-compare");
    const W = 840;
    const H = 190;
    const pad = { top: 20, right: 28, bottom: 32, left: 118 };
    const pw = W - pad.left - pad.right;
    const ph = H - pad.top - pad.bottom;
    const rows = [1, 2, 3].map((L) => res.summary[L]);
    const isLog = state.compareScale === "log";

    const maxVal = Math.max(...rows.map((r) => Math.max(r.p95, r.meanWealth)), res.totalContributed * 1.5);
    const minPos = Math.max(10, Math.min(...rows.map((r) => Math.max(10, r.p5)), res.totalContributed * 0.25));
    const logMin = Math.log10(minPos);
    const logMax = Math.log10(Math.max(minPos * 2, maxVal * 1.15));

    const xOf = (val) => {
      if (isLog) {
        const clamped = Math.max(minPos, val);
        return pad.left + ((Math.log10(clamped) - logMin) / (logMax - logMin)) * pw;
      }
      return pad.left + (Math.max(0, val) / (maxVal * 1.08)) * pw;
    };

    let grid = "";
    const ticks = [];
    if (isLog) {
      const startPow = Math.floor(logMin);
      const endPow = Math.ceil(logMax);
      for (let p = startPow; p <= endPow; p += 1) {
        for (const mult of [1, 2, 5]) {
          const v = mult * Math.pow(10, p);
          if (v >= minPos * 0.95 && v <= maxVal * 1.12) ticks.push(v);
        }
      }
    } else {
      for (let i = 0; i <= 5; i += 1) ticks.push((maxVal * 1.08 * i) / 5);
    }

    let lastTickX = -999;
    for (const v of ticks) {
      const x = xOf(v);
      if (x - lastTickX < 58) continue;
      lastTickX = x;
      grid += `<line class="grid-line" x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${H - pad.bottom}" />`;
      grid += `<text class="axis-text" x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle">${fmtMoneyAxis(v)}</text>`;
    }

    const baseLineX = xOf(res.totalContributed);
    grid += `<line class="zero-line" x1="${baseLineX.toFixed(1)}" y1="${pad.top - 4}" x2="${baseLineX.toFixed(1)}" y2="${H - pad.bottom}" />`;
    grid += `<text class="annotation-text" x="${baseLineX.toFixed(1)}" y="${pad.top - 7}" text-anchor="middle" fill="#c8cdd3">${tr("本金", "Invested")} ${fmtMoneyAxis(res.totalContributed)}</text>`;

    let bars = "";
    const rowH = ph / 3;
    rows.forEach((r, idx) => {
      const cy = pad.top + rowH * (idx + 0.5);
      const col = COLORS[r.leverage];
      const x5 = xOf(r.p5);
      const x25 = xOf(r.p25);
      const x50 = xOf(r.p50);
      const x75 = xOf(r.p75);
      const x95 = xOf(r.p95);
      const xMean = xOf(r.meanWealth);

      bars += `<text class="annotation-text" x="${pad.left - 12}" y="${(cy + 4).toFixed(1)}" text-anchor="end" fill="${col.stroke}">${tickerLabel(r.leverage)}</text>`;
      bars += `<line x1="${x5.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${x95.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${col.stroke}" stroke-opacity="0.55" stroke-width="2" />`;
      bars += `<line x1="${x5.toFixed(1)}" y1="${(cy - 7).toFixed(1)}" x2="${x5.toFixed(1)}" y2="${(cy + 7).toFixed(1)}" stroke="${col.stroke}" stroke-opacity="0.7" stroke-width="2" />`;
      bars += `<line x1="${x95.toFixed(1)}" y1="${(cy - 7).toFixed(1)}" x2="${x95.toFixed(1)}" y2="${(cy + 7).toFixed(1)}" stroke="${col.stroke}" stroke-opacity="0.7" stroke-width="2" />`;
      bars += `<rect x="${x25.toFixed(1)}" y="${(cy - 11).toFixed(1)}" width="${Math.max(3, x75 - x25).toFixed(1)}" height="22" rx="5" fill="${col.mid}" stroke="${col.stroke}" stroke-width="1.4" />`;
      bars += `<circle cx="${x50.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="#ffffff" stroke="#06090f" stroke-width="1.5" />`;
      bars += `<polygon points="${xMean.toFixed(1)},${(cy - 6).toFixed(1)} ${(xMean + 6).toFixed(1)},${cy.toFixed(1)} ${xMean.toFixed(1)},${(cy + 6).toFixed(1)} ${(xMean - 6).toFixed(1)},${cy.toFixed(1)}" fill="none" stroke="#58dfa4" stroke-width="1.8" />`;
    });

    svg.innerHTML = grid + bars;

    // Summary Table
    $("compare-tbody").innerHTML = rows
      .map((r) => {
        const col = COLORS[r.leverage].stroke;
        const cagrCls = r.cagrP50 >= 0 ? "sim-pos" : "sim-neg";
        const ddCls = r.medianMaxDrawdown >= 0.5 ? "sim-neg" : r.medianMaxDrawdown >= 0.28 ? "sim-warn" : "";
        const lossCls = r.probLoss >= 0.35 ? "sim-neg" : r.probLoss >= 0.15 ? "sim-warn" : "sim-pos";
        const underCls = r.leverage === 1 ? "" : r.probUnderperform1x >= 0.5 ? "sim-neg" : "sim-warn";
        return `<tr>
          <td><span class="sim-lev-tag"><i class="sim-lev-dot" style="background:${col}"></i>${tickerLabel(r.leverage)}</span></td>
          <td><strong>${fmtMoney(r.p50)}</strong></td>
          <td>${fmtMoney(r.meanWealth)}</td>
          <td>${fmtMoney(r.p10)}</td>
          <td>${fmtMoney(r.p90)}</td>
          <td class="${ddCls}">${fmtPct(-r.medianMaxDrawdown, 1)}</td>
          <td class="${lossCls}">${fmtPct(r.probLoss, 1)}</td>
          <td class="${underCls}">${r.leverage === 1 ? "—" : fmtPct(r.probUnderperform1x, 1)}</td>
          <td class="${cagrCls}">${fmtPct(r.cagrP50, 1, true)}</td>
        </tr>`;
      })
      .join("");
  }

  function renderFrontierAndDrag(res) {
    const frontier = engine.computeLeverageFrontier(state, 4);
    const lStar = res.optimalLeverage;
    $("pill-kelly-peak").textContent = !Number.isFinite(lStar)
      ? "L* > 4.0x"
      : `L* = ${lStar.toFixed(2)}x`;

    const svg = $("svg-frontier");
    const W = 420;
    const H = 235;
    const pad = { top: 20, right: 18, bottom: 30, left: 50 };
    const pw = W - pad.left - pad.right;
    const ph = H - pad.top - pad.bottom;

    const ysRaw = frontier.map((pt) => pt.medianCagr);
    let yMin = Math.min(...ysRaw, -0.05);
    let yMax = Math.max(...ysRaw, 0.1);
    const yPad = (yMax - yMin) * 0.14;
    yMin = Math.max(-1, yMin - yPad);
    yMax += yPad;
    const xOf = (L) => pad.left + (L / 4) * pw;
    const yOf = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * ph;

    let grid = "";
    for (let g = 0; g <= 4; g += 1) {
      const val = yMin + ((yMax - yMin) * g) / 4;
      const y = yOf(val);
      grid += `<line class="grid-line" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" />`;
      grid += `<text class="axis-text" x="${pad.left - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmtPct(val, 0)}</text>`;
    }
    for (let L = 0; L <= 4; L += 1) {
      const x = xOf(L);
      grid += `<line class="grid-line" x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${H - pad.bottom}" />`;
      grid += `<text class="axis-text" x="${x.toFixed(1)}" y="${H - 9}" text-anchor="middle">${L}x</text>`;
    }

    const zY = yOf(0);
    if (zY >= pad.top && zY <= H - pad.bottom) {
      grid += `<line class="zero-line" x1="${pad.left}" y1="${zY.toFixed(1)}" x2="${W - pad.right}" y2="${zY.toFixed(1)}" />`;
    }

    const line = buildLinePath(frontier.map((p) => xOf(p.leverage)), frontier.map((p) => yOf(p.medianCagr)));
    let markers = "";

    if (Number.isFinite(lStar) && lStar >= 0 && lStar <= 4) {
      const starDrift = engine.analyzeLeverageDrift(state, lStar);
      const sx = xOf(lStar);
      const sy = yOf(starDrift.medianCagr);
      markers += `<line x1="${sx.toFixed(1)}" y1="${pad.top}" x2="${sx.toFixed(1)}" y2="${H - pad.bottom}" stroke="#58dfa4" stroke-dasharray="3 3" stroke-opacity="0.7" />`;
      markers += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="#58dfa4" stroke="#06090f" stroke-width="1.5" />`;
      markers += `<text class="annotation-text" x="${Math.min(W - 38, Math.max(pad.left + 26, sx)).toFixed(1)}" y="${Math.max(pad.top + 10, sy - 9).toFixed(1)}" text-anchor="middle" fill="#58dfa4">L* ${lStar.toFixed(1)}x</text>`;
    }

    for (const L of [1, 2, 3]) {
      const d = res.summary[L].drift;
      const mx = xOf(L);
      const my = yOf(d.medianCagr);
      markers += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5" fill="${COLORS[L].stroke}" stroke="#06090f" stroke-width="1.6" />`;
      markers += `<text class="annotation-text" x="${mx.toFixed(1)}" y="${Math.min(H - pad.bottom - 4, my + 16).toFixed(1)}" text-anchor="middle" fill="${COLORS[L].stroke}">${L}x (${fmtPct(d.medianCagr, 1, true)})</text>`;
    }

    svg.innerHTML =
      grid +
      `<path d="${line}" fill="none" stroke="#c8cdd3" stroke-width="2.2" stroke-linejoin="round" />` +
      markers;

    // Drag Breakdown Bars
    const drags = [1, 2, 3].map((L) => res.summary[L].drift);
    const maxTotalDrag = Math.max(...drags.map((d) => d.totalVolDrag + d.borrowingDrag + d.feeDrag), 0.05);
    $("drag-rows").innerHTML = drags
      .map((d) => {
        const total = d.totalVolDrag + d.borrowingDrag + d.feeDrag;
        const wVol = (d.totalVolDrag / maxTotalDrag) * 100;
        const wRf = (d.borrowingDrag / maxTotalDrag) * 100;
        const wFee = (d.feeDrag / maxTotalDrag) * 100;
        const netCls = d.medianCagr >= 0 ? "sim-pos" : "sim-neg";
        return `<div class="drag-card">
          <div class="drag-card-head">
            <span class="sim-lev-tag"><i class="sim-lev-dot" style="background:${COLORS[d.leverage].stroke}"></i>${tickerLabel(d.leverage)}</span>
            <span>${tr("净中位年化", "Net Med")} <strong class="${netCls}">${fmtPct(d.medianCagr, 1, true)}</strong></span>
          </div>
          <div class="drag-track" aria-hidden="true">
            <span class="drag-seg-vol" style="width:${wVol.toFixed(1)}%"></span>
            <span class="drag-seg-rf" style="width:${wRf.toFixed(1)}%"></span>
            <span class="drag-seg-fee" style="width:${wFee.toFixed(1)}%"></span>
          </div>
          <div class="drag-meta">
            <span>${tr("毛收益", "Gross")} ${fmtPct(d.grossReturn, 1, true)}</span>
            <span>${tr("波动", "Vol")} −${fmtPct(d.totalVolDrag, 1)}</span>
            <span>${tr("融资", "Borrow")} −${fmtPct(d.borrowingDrag, 1)}</span>
            <span>${tr("费率", "Fee")} −${fmtPct(d.feeDrag, 2)}</span>
            <span><strong>${tr("合计", "Total")} −${fmtPct(total, 1)}</strong></span>
          </div>
        </div>`;
      })
      .join("");
  }

  function renderStressLab() {
    const scenario = engine.buildStressScenario(state.stressId, state);
    const descMap = {
      chop: tr(
        "横盘高波震荡：1x 每日交替涨跌 ±2.8%，252 个交易日后精准回到 0% 原点——直观呈现纯波动耗损与融资成本对 2x / 3x 的持续侵蚀。",
        "Sideways chop: 1x alternates ±2.8% daily and ends at 0.0% after 252 days — isolating pure daily-rebalancing volatility decay and borrowing cost.",
      ),
      vcrash: tr(
        "深 V 暴跌回本：1x 先经历高波动 −35% 急跌，再反弹 +53.8% 回到起点——即便原型 ETF 解套，2x / 3x 仍可能大幅亏损。",
        "V-shaped crash & recovery: 1x falls −35% amid elevated swings, then rallies +53.8% back to breakeven — showing why 2x / 3x remain underwater.",
      ),
      bear: tr(
        "高利率熊市：1x 全年高波动下跌 −30%，叠加当前设定的融资利率与管理费——检验极端下行时的回撤深度与回本难度。",
        "High-rate bear market: 1x drops −30% with choppy swings under your current borrowing rate and fee settings — exposing severe drawdown math.",
      ),
      bull: tr(
        "低波单边牛市：1x 温和稳步上涨 +25%——展示硬币的另一面：当趋势主导且波动极低时，日内再平衡会产生正复利加速。",
        "Smooth low-vol bull trend: 1x climbs +25% steadily — showing the flip side where daily rebalancing compounds above naive L× returns.",
      ),
    };
    $("stress-desc").textContent = descMap[state.stressId] || descMap.chop;

    const svg = $("svg-stress");
    const W = 840;
    const H = 245;
    const pad = { top: 18, right: 26, bottom: 30, left: 58 };
    const pw = W - pad.left - pad.right;
    const ph = H - pad.top - pad.bottom;

    const allVals = [...scenario.sampled[1], ...scenario.sampled[2], ...scenario.sampled[3], state.initialCapital];
    let yMin = Math.min(...allVals);
    let yMax = Math.max(...allVals);
    const yPad = Math.max(state.initialCapital * 0.08, (yMax - yMin) * 0.12);
    yMin = Math.max(0, yMin - yPad);
    yMax += yPad;

    const xs = scenario.sampledDays.map((d) => pad.left + (d / scenario.days) * pw);
    const yOf = (v) => pad.top + ((yMax - v) / (yMax - yMin)) * ph;

    let grid = "";
    for (let g = 0; g <= 4; g += 1) {
      const val = yMin + ((yMax - yMin) * g) / 4;
      const y = yOf(val);
      grid += `<line class="grid-line" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" />`;
      grid += `<text class="axis-text" x="${pad.left - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end">${fmtMoneyAxis(val)}</text>`;
    }
    for (const dayMark of [0, 63, 126, 189, 252]) {
      const x = pad.left + (dayMark / 252) * pw;
      const lbl = dayMark === 0 ? tr("起点", "Start") : isEn() ? `D${dayMark}` : `${dayMark}日`;
      grid += `<text class="axis-text" x="${x.toFixed(1)}" y="${H - 9}" text-anchor="middle">${lbl}</text>`;
    }

    const baseY = yOf(state.initialCapital);
    grid += `<line class="zero-line" x1="${pad.left}" y1="${baseY.toFixed(1)}" x2="${W - pad.right}" y2="${baseY.toFixed(1)}" />`;

    let lines = "";
    for (const L of [1, 2, 3]) {
      const ys = scenario.sampled[L].map(yOf);
      lines += `<path d="${buildLinePath(xs, ys)}" fill="none" stroke="${COLORS[L].stroke}" stroke-width="${L === 1 ? 2.2 : 2.5}" stroke-linejoin="round" />`;
      const endX = xs[xs.length - 1];
      const endY = ys[ys.length - 1];
      lines += `<circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="4.2" fill="${COLORS[L].stroke}" stroke="#06090f" stroke-width="1.5" />`;
    }

    svg.innerHTML = grid + lines;

    $("stress-cards").innerHTML = [1, 2, 3]
      .map((L) => {
        const end = scenario.ends[L];
        const cls = end.totalReturn > 0.001 ? "sim-pos" : end.totalReturn < -0.001 ? "sim-neg" : "";
        return `<article class="sim-stress-card">
          <span><i class="sim-lev-dot" style="display:inline-block;margin-right:6px;background:${COLORS[L].stroke}"></i>${tickerLabel(L)}</span>
          <strong>${fmtMoney(end.endWealth)}</strong>
          <em class="${cls}">${fmtPct(end.totalReturn, 1, true)} · ${tr("最大回撤", "Max DD")} ${fmtPct(-end.maxDrawdown, 1)}</em>
        </article>`;
      })
      .join("");
  }

  function exportCsv() {
    if (!lastResult) return;
    const headers = [
      "Leverage",
      "Label",
      "TotalInvestedUSD",
      "MedianWealthUSD",
      "MeanWealthUSD",
      "P10WealthUSD",
      "P90WealthUSD",
      "MedianMaxDrawdownPct",
      "ProbLossPct",
      "ProbUnderperform1xPct",
      "MedianCAGRPct",
      "VolDragPctPerYr",
      "BorrowDragPctPerYr",
      "FeeDragPctPerYr",
    ];
    const rows = [1, 2, 3].map((L) => {
      const s = lastResult.summary[L];
      const d = s.drift;
      return [
        `${L}x`,
        `"${tickerLabel(L)}"`,
        s.totalContributed.toFixed(2),
        s.p50.toFixed(2),
        s.meanWealth.toFixed(2),
        s.p10.toFixed(2),
        s.p90.toFixed(2),
        (-s.medianMaxDrawdown * 100).toFixed(2),
        (s.probLoss * 100).toFixed(2),
        (s.probUnderperform1x * 100).toFixed(2),
        (s.cagrP50 * 100).toFixed(2),
        (d.totalVolDrag * 100).toFixed(2),
        (d.borrowingDrag * 100).toFixed(2),
        (d.feeDrag * 100).toFixed(2),
      ].join(",");
    });
    const meta = `# Lemon Market Notes Simulator (https://lemonhouse.app/simulator.html) | years=${state.years} return=${(state.annualReturn * 100).toFixed(1)}% vol=${(state.annualVol * 100).toFixed(1)}% rf=${(state.riskFreeRate * 100).toFixed(2)}% seed=${state.seed}`;
    const csv = [meta, headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    const slug = (state.symbol || state.preset || "custom").toLowerCase().replace(/[^a-z0-9.-]/g, "");
    link.download = `lemon-etf-risk-${slug}-${state.years}y.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    showToast(tr("已导出 CSV 汇总表", "Exported CSV summary"));
  }

  function renderAll(res) {
    syncOutputs();
    renderTickerContext();
    renderVerdictAndKpis(res);
    renderParadoxCharts(res);
    renderComparison(res);
    renderFrontierAndDrag(res);
    renderStressLab();
  }

  function runAndRender() {
    lastHoverYear = null;
    lastResult = engine.runMonteCarlo(state, [1, 2, 3]);
    renderAll(lastResult);
  }

  let debounceTimer = 0;
  function scheduleRun() {
    state.preset = "";
    syncOutputs();
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runAndRender, 45);
  }

  function bindControls() {
    $("input-capital").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v >= 100) {
        state.initialCapital = Math.min(1e8, v);
        scheduleRun();
      }
    });
    $("input-dca").addEventListener("input", (e) => {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v >= 0) {
        state.monthlyContribution = Math.min(1e6, v);
        scheduleRun();
      }
    });
    $("input-years").addEventListener("input", (e) => {
      state.years = Math.round(Number(e.target.value));
      scheduleRun();
    });
    $("input-return").addEventListener("input", (e) => {
      state.annualReturn = Number(e.target.value) / 100;
      scheduleRun();
    });
    $("input-vol").addEventListener("input", (e) => {
      state.annualVol = Number(e.target.value) / 100;
      scheduleRun();
    });
    $("input-rf").addEventListener("input", (e) => {
      state.riskFreeRate = Number(e.target.value) / 100;
      scheduleRun();
    });
    $("input-fee-base").addEventListener("input", (e) => {
      state.baseExpense = Number(e.target.value) / 100;
      scheduleRun();
    });
    $("input-fee-lev").addEventListener("input", (e) => {
      state.leveragedExpense = Number(e.target.value) / 100;
      scheduleRun();
    });
    $("input-paths").addEventListener("input", (e) => {
      state.paths = Math.round(Number(e.target.value));
      scheduleRun();
    });

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });

    document.querySelectorAll("[data-symbol]").forEach((btn) => {
      btn.addEventListener("click", () => applySymbol(btn.dataset.symbol));
    });

    const customForm = $("custom-ticker-form");
    const customInput = $("custom-ticker-input");
    if (customForm && customInput) {
      customForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const ok = applySymbol(customInput.value);
        if (ok) {
          showToast(
            isEn()
              ? `Switched ticker to ${state.symbol}`
              : `已切换模拟标的为 ${state.symbol}`,
          );
        }
      });
    }

    const rvBtn = $("btn-apply-rv20");
    if (rvBtn) {
      rvBtn.addEventListener("click", () => {
        const pct = Number(rvBtn.dataset.rvPct);
        if (!Number.isFinite(pct) || pct <= 0) return;
        state.preset = "";
        state.annualVol = Math.min(1.2, Math.max(0.01, pct / 100));
        syncInputsFromState();
        runAndRender();
        showToast(
          isEn()
            ? `Applied ${state.symbol} 20D realized volatility (${pct}%)`
            : `已套用 ${state.symbol} 近 20 日实际波动率（${pct}%）`,
        );
      });
    }

    document.querySelectorAll("[data-paradox-lev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.paradoxLev = Number(btn.dataset.paradoxLev);
        syncOutputs();
        if (lastResult) {
          renderVerdictAndKpis(lastResult);
          renderParadoxCharts(lastResult);
        }
      });
    });

    document.querySelectorAll("[data-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.compareScale = btn.dataset.scale;
        syncOutputs();
        if (lastResult) renderComparison(lastResult);
      });
    });

    document.querySelectorAll("[data-stress]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stressId = btn.dataset.stress;
        syncOutputs();
        renderStressLab();
      });
    });

    $("btn-reroll").addEventListener("click", () => {
      state.seed = ((state.seed * 1103515245 + 12345) & 0x7fffffff) || 1;
      runAndRender();
      showToast(tr("已生成新的随机路径", "Generated fresh Monte Carlo paths"));
    });

    $("btn-reset").addEventListener("click", () => {
      state.seed = 20261207;
      state.paths = 500;
      applyPreset("qqq");
    });

    $("btn-copy-link").addEventListener("click", async () => {
      const shareUrl = buildShareUrl();
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast(tr("场景链接已复制，可直接分享", "Scenario link copied!"));
      } catch (_error) {
        history.replaceState(history.state, "", shareUrl);
        showToast(tr("已更新地址栏参数，请手动复制", "URL updated — copy from your address bar"));
      }
    });

    $("btn-export-csv").addEventListener("click", exportCsv);

    window.addEventListener("lemon:langchange", () => {
      if (lastResult) renderAll(lastResult);
    });
  }

  hydrateFromUrl();
  syncInputsFromState();
  bindControls();
  runAndRender();
  loadTickerMetadata();
})();
