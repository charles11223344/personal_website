(function exposeLemonSimEngine(root, factory) {
  "use strict";

  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LemonSimEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function lemonSimEngineFactory() {
  "use strict";

  const TRADING_DAYS_PER_YEAR = 252;

  const PRESETS = Object.freeze({
    qqq: Object.freeze({
      id: "qqq",
      labelZh: "Nasdaq-100（QQQ / QLD / TQQQ）",
      labelEn: "Nasdaq-100 (QQQ / QLD / TQQQ)",
      shortZh: "QQQ 科技",
      shortEn: "QQQ / TQQQ",
      tickers: Object.freeze({ 1: "QQQ", 2: "QLD", 3: "TQQQ" }),
      initialCapital: 10000,
      monthlyContribution: 0,
      years: 10,
      annualReturn: 0.13,
      annualVol: 0.23,
      riskFreeRate: 0.045,
      baseExpense: 0.002,
      leveragedExpense: 0.0095,
    }),
    spy: Object.freeze({
      id: "spy",
      labelZh: "标普 500（SPY / SSO / UPRO）",
      labelEn: "S&P 500 (SPY / SSO / UPRO)",
      shortZh: "SPY 大盘",
      shortEn: "SPY / UPRO",
      tickers: Object.freeze({ 1: "SPY", 2: "SSO", 3: "UPRO" }),
      initialCapital: 10000,
      monthlyContribution: 0,
      years: 20,
      annualReturn: 0.1,
      annualVol: 0.16,
      riskFreeRate: 0.045,
      baseExpense: 0.0009,
      leveragedExpense: 0.0091,
    }),
    soxl: Object.freeze({
      id: "soxl",
      labelZh: "半导体（SOXX / 2x / SOXL）",
      labelEn: "Semis (SOXX / 2x / SOXL)",
      shortZh: "SOXL 半导体",
      shortEn: "SOXX / SOXL",
      tickers: Object.freeze({ 1: "SOXX", 2: "2x Semi", 3: "SOXL" }),
      initialCapital: 10000,
      monthlyContribution: 0,
      years: 5,
      annualReturn: 0.15,
      annualVol: 0.36,
      riskFreeRate: 0.045,
      baseExpense: 0.0035,
      leveragedExpense: 0.0096,
    }),
    single: Object.freeze({
      id: "single",
      labelZh: "高波动科技个股（1x / 2x / 3x）",
      labelEn: "High-Vol Tech Stock (1x / 2x / 3x)",
      shortZh: "高波动个股",
      shortEn: "High-Vol Tech",
      tickers: Object.freeze({ 1: "1x Base", 2: "2x ETF", 3: "3x ETF" }),
      initialCapital: 10000,
      monthlyContribution: 0,
      years: 5,
      annualReturn: 0.16,
      annualVol: 0.48,
      riskFreeRate: 0.045,
      baseExpense: 0.0,
      leveragedExpense: 0.0115,
    }),
    chop: Object.freeze({
      id: "chop",
      labelZh: "高利率震荡市（低收益 + 高波动）",
      labelEn: "High-Rate Choppy Market",
      shortZh: "高利率震荡",
      shortEn: "Rate Chop",
      tickers: Object.freeze({ 1: "1x", 2: "2x", 3: "3x" }),
      initialCapital: 10000,
      monthlyContribution: 0,
      years: 5,
      annualReturn: 0.04,
      annualVol: 0.3,
      riskFreeRate: 0.05,
      baseExpense: 0.001,
      leveragedExpense: 0.0095,
    }),
  });

  const STOCK_PROFILES = Object.freeze({
    SPY: Object.freeze({ name: "SPDR S&P 500 ETF", tickers: Object.freeze({ 1: "SPY", 2: "SSO", 3: "UPRO" }), years: 20, annualReturn: 0.1, annualVol: 0.16, baseExpense: 0.0009, leveragedExpense: 0.0091 }),
    QQQ: Object.freeze({ name: "Invesco QQQ Trust", tickers: Object.freeze({ 1: "QQQ", 2: "QLD", 3: "TQQQ" }), years: 10, annualReturn: 0.13, annualVol: 0.23, baseExpense: 0.002, leveragedExpense: 0.0095 }),
    SOXX: Object.freeze({ name: "iShares Semiconductor ETF", tickers: Object.freeze({ 1: "SOXX", 2: "Semi", 3: "SOXL" }), years: 5, annualReturn: 0.15, annualVol: 0.36, baseExpense: 0.0035, leveragedExpense: 0.0096 }),
    SOXL: Object.freeze({ name: "Semiconductor (SOXX / SOXL)", tickers: Object.freeze({ 1: "SOXX", 2: "Semi", 3: "SOXL" }), years: 5, annualReturn: 0.15, annualVol: 0.36, baseExpense: 0.0035, leveragedExpense: 0.0096 }),
    SMH: Object.freeze({ name: "VanEck Semiconductor ETF", tickers: Object.freeze({ 1: "SMH", 2: "SMH", 3: "SMH" }), years: 5, annualReturn: 0.15, annualVol: 0.34, baseExpense: 0.0035, leveragedExpense: 0.0095 }),
    NVDA: Object.freeze({ name: "NVIDIA", tickers: Object.freeze({ 1: "NVDA", 2: "NVDL", 3: "NVDA" }), years: 5, annualReturn: 0.18, annualVol: 0.48, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    MU: Object.freeze({ name: "Micron Technology", tickers: Object.freeze({ 1: "MU", 2: "MU", 3: "MU" }), years: 5, annualReturn: 0.14, annualVol: 0.48, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    AMD: Object.freeze({ name: "Advanced Micro Devices", tickers: Object.freeze({ 1: "AMD", 2: "AMD", 3: "AMD" }), years: 5, annualReturn: 0.15, annualVol: 0.48, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    AVGO: Object.freeze({ name: "Broadcom", tickers: Object.freeze({ 1: "AVGO", 2: "AVGO", 3: "AVGO" }), years: 5, annualReturn: 0.15, annualVol: 0.38, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    TSLA: Object.freeze({ name: "Tesla", tickers: Object.freeze({ 1: "TSLA", 2: "TSLL", 3: "TSLA" }), years: 5, annualReturn: 0.15, annualVol: 0.58, baseExpense: 0.0, leveragedExpense: 0.0108 }),
    SPCX: Object.freeze({ name: "SPCX", tickers: Object.freeze({ 1: "SPCX", 2: "SPCX", 3: "SPCX" }), years: 5, annualReturn: 0.15, annualVol: 0.52, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    TSM: Object.freeze({ name: "Taiwan Semiconductor", tickers: Object.freeze({ 1: "TSM", 2: "TSM", 3: "TSM" }), years: 5, annualReturn: 0.14, annualVol: 0.36, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    PLTR: Object.freeze({ name: "Palantir Technologies", tickers: Object.freeze({ 1: "PLTR", 2: "PLTR", 3: "PLTR" }), years: 5, annualReturn: 0.16, annualVol: 0.6, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    AAPL: Object.freeze({ name: "Apple", tickers: Object.freeze({ 1: "AAPL", 2: "AAPL", 3: "AAPL" }), years: 10, annualReturn: 0.12, annualVol: 0.27, baseExpense: 0.0, leveragedExpense: 0.0105 }),
    MSFT: Object.freeze({ name: "Microsoft", tickers: Object.freeze({ 1: "MSFT", 2: "MSFT", 3: "MSFT" }), years: 10, annualReturn: 0.12, annualVol: 0.26, baseExpense: 0.0, leveragedExpense: 0.0105 }),
    GOOGL: Object.freeze({ name: "Alphabet", tickers: Object.freeze({ 1: "GOOGL", 2: "GOOGL", 3: "GOOGL" }), years: 10, annualReturn: 0.12, annualVol: 0.29, baseExpense: 0.0, leveragedExpense: 0.0105 }),
    AMZN: Object.freeze({ name: "Amazon", tickers: Object.freeze({ 1: "AMZN", 2: "AMZN", 3: "AMZN" }), years: 10, annualReturn: 0.13, annualVol: 0.32, baseExpense: 0.0, leveragedExpense: 0.0105 }),
    META: Object.freeze({ name: "Meta Platforms", tickers: Object.freeze({ 1: "META", 2: "META", 3: "META" }), years: 5, annualReturn: 0.14, annualVol: 0.37, baseExpense: 0.0, leveragedExpense: 0.0105 }),
    MRVL: Object.freeze({ name: "Marvell Technology", tickers: Object.freeze({ 1: "MRVL", 2: "MRVL", 3: "MRVL" }), years: 5, annualReturn: 0.13, annualVol: 0.48, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    COHR: Object.freeze({ name: "Coherent", tickers: Object.freeze({ 1: "COHR", 2: "COHR", 3: "COHR" }), years: 5, annualReturn: 0.13, annualVol: 0.5, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    BE: Object.freeze({ name: "Bloom Energy", tickers: Object.freeze({ 1: "BE", 2: "BE", 3: "BE" }), years: 5, annualReturn: 0.14, annualVol: 0.65, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    ORCL: Object.freeze({ name: "Oracle", tickers: Object.freeze({ 1: "ORCL", 2: "ORCL", 3: "ORCL" }), years: 5, annualReturn: 0.12, annualVol: 0.34, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    SNDK: Object.freeze({ name: "SanDisk", tickers: Object.freeze({ 1: "SNDK", 2: "SNDK", 3: "SNDK" }), years: 5, annualReturn: 0.13, annualVol: 0.5, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    CRWV: Object.freeze({ name: "CoreWeave", tickers: Object.freeze({ 1: "CRWV", 2: "CRWV", 3: "CRWV" }), years: 5, annualReturn: 0.14, annualVol: 0.65, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    SNOW: Object.freeze({ name: "Snowflake", tickers: Object.freeze({ 1: "SNOW", 2: "SNOW", 3: "SNOW" }), years: 5, annualReturn: 0.13, annualVol: 0.48, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    INTC: Object.freeze({ name: "Intel", tickers: Object.freeze({ 1: "INTC", 2: "INTC", 3: "INTC" }), years: 5, annualReturn: 0.1, annualVol: 0.44, baseExpense: 0.0, leveragedExpense: 0.0115 }),
    MSTR: Object.freeze({ name: "MicroStrategy", tickers: Object.freeze({ 1: "MSTR", 2: "MSTR", 3: "MSTR" }), years: 5, annualReturn: 0.16, annualVol: 0.78, baseExpense: 0.0, leveragedExpense: 0.0125 }),
  });

  function sanitizeTicker(raw) {
    const cleaned = String(raw || "")
      .trim()
      .toUpperCase()
      .replace(/^\$+/, "")
      .replace(/[^A-Z0-9.-]/g, "")
      .slice(0, 10);
    return /^[A-Z][A-Z0-9.-]*$/.test(cleaned) ? cleaned : "";
  }

  function buildTickerProfile(rawSymbol) {
    const symbol = sanitizeTicker(rawSymbol);
    if (!symbol) return null;
    const known = STOCK_PROFILES[symbol];
    if (known) {
      return {
        symbol,
        isCurated: true,
        name: known.name,
        tickers: known.tickers,
        years: known.years,
        annualReturn: known.annualReturn,
        annualVol: known.annualVol,
        riskFreeRate: 0.045,
        baseExpense: known.baseExpense,
        leveragedExpense: known.leveragedExpense,
      };
    }
    return {
      symbol,
      isCurated: false,
      name: symbol,
      tickers: { 1: symbol, 2: symbol, 3: symbol },
      years: 5,
      annualReturn: 0.12,
      annualVol: 0.38,
      riskFreeRate: 0.045,
      baseExpense: 0.0,
      leveragedExpense: 0.0115,
    };
  }

  /**
   * Sample annualized realized volatility from daily close prices (log returns).
   */
  function computeRealizedVol(prices) {
    if (!Array.isArray(prices) || prices.length < 3) return null;
    const rets = [];
    for (let i = 1; i < prices.length; i += 1) {
      const prev = Number(prices[i - 1]);
      const curr = Number(prices[i]);
      if (Number.isFinite(prev) && Number.isFinite(curr) && prev > 0 && curr > 0) {
        rets.push(Math.log(curr / prev));
      }
    }
    if (rets.length < 2) return null;
    let sum = 0;
    for (let i = 0; i < rets.length; i += 1) sum += rets[i];
    const mean = sum / rets.length;
    let sq = 0;
    for (let i = 0; i < rets.length; i += 1) {
      const diff = rets[i] - mean;
      sq += diff * diff;
    }
    const sampleVar = sq / (rets.length - 1);
    return Math.sqrt(sampleVar * TRADING_DAYS_PER_YEAR);
  }

  function clamp(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  function normalizeParams(raw) {
    const input = raw || {};
    return {
      initialCapital: clamp(input.initialCapital, 100, 100000000, 10000),
      monthlyContribution: clamp(input.monthlyContribution, 0, 1000000, 0),
      years: Math.round(clamp(input.years, 1, 30, 10)),
      annualReturn: clamp(input.annualReturn, -0.3, 0.5, 0.13),
      annualVol: clamp(input.annualVol, 0.0, 1.2, 0.23),
      riskFreeRate: clamp(input.riskFreeRate, 0.0, 0.15, 0.045),
      baseExpense: clamp(input.baseExpense, 0.0, 0.05, 0.002),
      leveragedExpense: clamp(input.leveragedExpense, 0.0, 0.05, 0.0095),
      paths: Math.round(clamp(input.paths, 100, 2000, 500)),
      seed: Math.floor(clamp(input.seed, 1, 2147483646, 20261207)),
    };
  }

  // Standard normal CDF (Abramowitz & Stegun 7.1.26 approximation, max error < 1.5e-7)
  function normalCdf(x) {
    if (x === Infinity) return 1;
    if (x === -Infinity) return 0;
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly =
      t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    const erf = 1 - poly * Math.exp(-z * z);
    return 0.5 * (1 + sign * erf);
  }

  // Mulberry32 deterministic PRNG
  function createRng(seed) {
    let state = (seed >>> 0) || 1;
    return function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Box-Muller normal generator returning a pair
  function nextGaussian(rng) {
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = rng();
    while (v <= 1e-12) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    if (sorted.length === 1) return sorted[0];
    const idx = clamp(p, 0, 1, 0.5) * (sorted.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  }

  function meanAndStd(values) {
    if (!values.length) return { mean: 0, std: 0 };
    let sum = 0;
    for (let i = 0; i < values.length; i += 1) sum += values[i];
    const mean = sum / values.length;
    if (values.length < 2) return { mean, std: 0 };
    let sq = 0;
    for (let i = 0; i < values.length; i += 1) {
      const diff = values[i] - mean;
      sq += diff * diff;
    }
    return { mean, std: Math.sqrt(sq / values.length) };
  }

  function expenseForLeverage(params, leverage) {
    if (leverage <= 1) return params.baseExpense * Math.max(0, leverage);
    return params.leveragedExpense;
  }

  /**
   * Continuous-time Ito log-drift decomposition for a daily-rebalanced leveraged ETF:
   *   g(L) = L * mu - max(0, L - 1) * rf - fee(L) - 0.5 * L^2 * sigma^2
   */
  function analyzeLeverageDrift(rawParams, leverage) {
    const p = normalizeParams(rawParams);
    const L = Number(leverage);
    const grossReturn = L * p.annualReturn;
    const borrowingDrag = Math.max(0, L - 1) * p.riskFreeRate;
    const feeDrag = expenseForLeverage(p, L);
    const totalVolDrag = 0.5 * L * L * p.annualVol * p.annualVol;
    const excessVolDrag = 0.5 * L * Math.max(0, L - 1) * p.annualVol * p.annualVol;
    const logDrift = grossReturn - borrowingDrag - feeDrag - totalVolDrag;
    const medianCagr = Math.exp(logDrift) - 1;
    const arithmeticNetDrift = grossReturn - borrowingDrag - feeDrag;
    const effectiveVol = Math.abs(L) * p.annualVol;
    return {
      leverage: L,
      grossReturn,
      borrowingDrag,
      feeDrag,
      totalVolDrag,
      excessVolDrag,
      logDrift,
      medianCagr,
      arithmeticNetDrift,
      effectiveVol,
    };
  }

  /**
   * Unconstrained continuous-time Kelly (maximum median compounding) leverage:
   *   L* = (mu - rf) / sigma^2
   */
  function optimalLeverage(rawParams) {
    const p = normalizeParams(rawParams);
    if (p.annualVol < 1e-6) return p.annualReturn > p.riskFreeRate ? Infinity : 0;
    return (p.annualReturn - p.riskFreeRate) / (p.annualVol * p.annualVol);
  }

  /**
   * Exact analytical horizon curves (lump sum) illustrating the Time Diversification Paradox:
   * annualized return spread shrinks (~1/sqrt(t)), while terminal dollar spread expands.
   */
  function computeHorizonCurves(rawParams, leverage) {
    const p = normalizeParams(rawParams);
    const d = analyzeLeverageDrift(p, leverage);
    const d1 = analyzeLeverageDrift(p, 1);
    const z10 = -1.2815515655;
    const z25 = -0.6744897502;
    const z75 = 0.6744897502;
    const z90 = 1.2815515655;
    const series = [];

    for (let t = 1; t <= p.years; t += 1) {
      const sqrtT = Math.sqrt(t);
      const sigT = d.effectiveVol * sqrtT;
      const muLogT = d.logDrift * t;
      const annSig = d.effectiveVol / sqrtT;

      const cagrFromZ = (z) => Math.exp(d.logDrift + z * annSig) - 1;
      const wealthFromZ = (z) => p.initialCapital * Math.exp(muLogT + z * sigT);

      const expectedWealth = p.initialCapital * Math.exp(d.arithmeticNetDrift * t);
      const varFactor = sigT > 0 ? Math.sqrt(Math.max(0, Math.expm1(sigT * sigT))) : 0;
      const wealthStd = expectedWealth * varFactor;

      const probLoss = sigT > 1e-9 ? normalCdf(-muLogT / sigT) : muLogT < 0 ? 1 : 0;
      let probUnderperform1x = 0;
      if (leverage > 1) {
        const diffDrift = (d.logDrift - d1.logDrift) * t;
        const diffSig = (leverage - 1) * p.annualVol * sqrtT;
        probUnderperform1x = diffSig > 1e-9 ? normalCdf(-diffDrift / diffSig) : diffDrift < 0 ? 1 : 0;
      }

      series.push({
        year: t,
        cagrP10: cagrFromZ(z10),
        cagrP25: cagrFromZ(z25),
        cagrP50: cagrFromZ(0),
        cagrP75: cagrFromZ(z75),
        cagrP90: cagrFromZ(z90),
        cagrSpread: cagrFromZ(z90) - cagrFromZ(z10),
        cagrLogStd: annSig,
        wealthP10: wealthFromZ(z10),
        wealthP25: wealthFromZ(z25),
        wealthP50: wealthFromZ(0),
        wealthP75: wealthFromZ(z75),
        wealthP90: wealthFromZ(z90),
        wealthMean: expectedWealth,
        wealthStd,
        wealthSpread: wealthFromZ(z90) - wealthFromZ(z10),
        probLoss,
        probUnderperform1x,
      });
    }
    return series;
  }

  /**
   * Median CAGR frontier across leverage L = 0.0 to 4.0 in 0.1 increments.
   */
  function computeLeverageFrontier(rawParams, maxLeverage) {
    const p = normalizeParams(rawParams);
    const maxL = clamp(maxLeverage, 1, 5, 4);
    const points = [];
    const steps = Math.round(maxL * 10);
    for (let i = 0; i <= steps; i += 1) {
      const L = Number((i / 10).toFixed(1));
      const d = analyzeLeverageDrift(p, L);
      points.push({
        leverage: L,
        medianCagr: d.medianCagr,
        logDrift: d.logDrift,
        grossReturn: d.grossReturn,
        totalVolDrag: d.totalVolDrag,
        borrowingDrag: d.borrowingDrag,
        feeDrag: d.feeDrag,
      });
    }
    return points;
  }

  /**
   * Paired Monte Carlo simulation sharing the exact same underlying shock sequence
   * across 1x, 2x, and 3x daily/high-frequency rebalanced funds.
   * Supports optional monthly DCA contributions.
   */
  function runMonteCarlo(rawParams, leverages) {
    const p = normalizeParams(rawParams);
    const levList = Array.isArray(leverages) && leverages.length ? leverages : [1, 2, 3];
    // Use exact 252 daily steps for <= 12Y and 126 semi-weekly steps for longer horizons to stay <30ms
    const stepsPerYear = p.years <= 12 ? TRADING_DAYS_PER_YEAR : 126;
    const totalSteps = p.years * stepsPerYear;
    const dt = 1 / stepsPerYear;
    const sqrtDt = Math.sqrt(dt);
    const underlyingLogStepDrift = (p.annualReturn - 0.5 * p.annualVol * p.annualVol) * dt;
    const contribPerMonth = p.monthlyContribution;
    const contribInterval = stepsPerYear / 12;
    const totalContributed = p.initialCapital + contribPerMonth * 12 * p.years;

    const rng = createRng(p.seed);
    const terminalByLev = new Map();
    const maxDdByLev = new Map();
    const cagrByLev = new Map();
    const yearlyByLev = new Map();
    const samplePaths = [];
    const SAMPLE_COUNT = 5;

    for (const L of levList) {
      terminalByLev.set(L, new Array(p.paths));
      maxDdByLev.set(L, new Array(p.paths));
      cagrByLev.set(L, new Array(p.paths));
      const yearly = [];
      for (let y = 0; y < p.years; y += 1) yearly.push(new Array(p.paths));
      yearlyByLev.set(L, yearly);
    }

    const dragStepByLev = new Map();
    for (const L of levList) {
      const annualCost = Math.max(0, L - 1) * p.riskFreeRate + expenseForLeverage(p, L);
      dragStepByLev.set(L, annualCost * dt);
    }

    for (let pathIdx = 0; pathIdx < p.paths; pathIdx += 1) {
      const wealth = {};
      const peak = {};
      const maxDd = {};
      const trackSample = pathIdx < SAMPLE_COUNT;
      const sample = trackSample ? {} : null;

      for (const L of levList) {
        wealth[L] = p.initialCapital;
        peak[L] = p.initialCapital;
        maxDd[L] = 0;
        if (trackSample) sample[L] = [p.initialCapital];
      }

      let nextContribStep = contribPerMonth > 0 ? contribInterval : Infinity;
      let contribsDone = 0;
      const totalMonths = p.years * 12;

      for (let step = 1; step <= totalSteps; step += 1) {
        const z = p.annualVol > 0 ? nextGaussian(rng) : 0;
        // Exact GBM simple period return for underlying asset
        const rBase = Math.exp(underlyingLogStepDrift + p.annualVol * sqrtDt * z) - 1;

        for (let k = 0; k < levList.length; k += 1) {
          const L = levList[k];
          if (wealth[L] > 0) {
            const rLev = L * rBase - dragStepByLev.get(L);
            wealth[L] = rLev <= -1 ? 0 : wealth[L] * (1 + rLev);
          }
        }

        while (contribPerMonth > 0 && contribsDone < totalMonths && step + 1e-9 >= nextContribStep) {
          for (let k = 0; k < levList.length; k += 1) {
            const L = levList[k];
            wealth[L] += contribPerMonth;
          }
          contribsDone += 1;
          nextContribStep += contribInterval;
        }

        for (let k = 0; k < levList.length; k += 1) {
          const L = levList[k];
          if (wealth[L] > peak[L]) peak[L] = wealth[L];
          if (peak[L] > 0) {
            const dd = (peak[L] - wealth[L]) / peak[L];
            if (dd > maxDd[L]) maxDd[L] = dd;
          }
        }

        if (step % stepsPerYear === 0) {
          const yearIdx = step / stepsPerYear - 1;
          for (let k = 0; k < levList.length; k += 1) {
            const L = levList[k];
            yearlyByLev.get(L)[yearIdx][pathIdx] = wealth[L];
            if (trackSample) sample[L].push(wealth[L]);
          }
        }
      }

      for (const L of levList) {
        const endW = wealth[L];
        terminalByLev.get(L)[pathIdx] = endW;
        maxDdByLev.get(L)[pathIdx] = maxDd[L];
        const ratio = totalContributed > 0 ? endW / totalContributed : 0;
        cagrByLev.get(L)[pathIdx] = ratio > 0 ? Math.pow(ratio, 1 / p.years) - 1 : -1;
      }

      if (trackSample) samplePaths.push(sample);
    }

    const baseTerminals = terminalByLev.get(1);
    const summary = {};
    const yearlyFans = {};

    for (const L of levList) {
      const rawW = terminalByLev.get(L);
      const sortedW = rawW.slice().sort((a, b) => a - b);
      const sortedDd = maxDdByLev.get(L).slice().sort((a, b) => a - b);
      const rawCagr = cagrByLev.get(L);
      const sortedCagr = rawCagr.slice().sort((a, b) => a - b);
      const wStats = meanAndStd(rawW);
      const cStats = meanAndStd(rawCagr);

      let lossCount = 0;
      let drop50Count = 0;
      let underperform1xCount = 0;
      for (let i = 0; i < p.paths; i += 1) {
        if (rawW[i] < totalContributed) lossCount += 1;
        if (rawW[i] < totalContributed * 0.5) drop50Count += 1;
        if (baseTerminals && L !== 1 && rawW[i] < baseTerminals[i]) underperform1xCount += 1;
      }

      const drift = analyzeLeverageDrift(p, L);
      summary[L] = {
        leverage: L,
        totalContributed,
        meanWealth: wStats.mean,
        stdWealth: wStats.std,
        minWealth: sortedW[0],
        maxWealth: sortedW[sortedW.length - 1],
        p5: percentile(sortedW, 0.05),
        p10: percentile(sortedW, 0.1),
        p25: percentile(sortedW, 0.25),
        p50: percentile(sortedW, 0.5),
        p75: percentile(sortedW, 0.75),
        p90: percentile(sortedW, 0.9),
        p95: percentile(sortedW, 0.95),
        cagrMean: cStats.mean,
        cagrStd: cStats.std,
        cagrP10: percentile(sortedCagr, 0.1),
        cagrP50: percentile(sortedCagr, 0.5),
        cagrP90: percentile(sortedCagr, 0.9),
        medianMaxDrawdown: percentile(sortedDd, 0.5),
        p90MaxDrawdown: percentile(sortedDd, 0.9),
        probLoss: lossCount / p.paths,
        probDrop50: drop50Count / p.paths,
        probUnderperform1x: L === 1 ? 0 : underperform1xCount / p.paths,
        drift,
      };

      yearlyFans[L] = yearlyByLev.get(L).map((arr, idx) => {
        const y = idx + 1;
        const investedAtY = p.initialCapital + contribPerMonth * 12 * y;
        const s = arr.slice().sort((a, b) => a - b);
        const ws = meanAndStd(arr);
        const toCagr = (val) => (val > 0 && investedAtY > 0 ? Math.pow(val / investedAtY, 1 / y) - 1 : -1);
        const cagrArr = arr.map(toCagr);
        const cs = meanAndStd(cagrArr);
        const sc = cagrArr.slice().sort((a, b) => a - b);
        return {
          year: y,
          invested: investedAtY,
          wealthP10: percentile(s, 0.1),
          wealthP25: percentile(s, 0.25),
          wealthP50: percentile(s, 0.5),
          wealthP75: percentile(s, 0.75),
          wealthP90: percentile(s, 0.9),
          wealthMean: ws.mean,
          wealthStd: ws.std,
          cagrP10: percentile(sc, 0.1),
          cagrP25: percentile(sc, 0.25),
          cagrP50: percentile(sc, 0.5),
          cagrP75: percentile(sc, 0.75),
          cagrP90: percentile(sc, 0.9),
          cagrStd: cs.std,
        };
      });
    }

    return {
      params: p,
      stepsPerYear,
      totalContributed,
      optimalLeverage: optimalLeverage(p),
      summary,
      yearlyFans,
      samplePaths,
    };
  }

  /**
   * Four deterministic daily-rebalanced path-dependence stress regimes
   * demonstrating why path shape matters even for identical endpoint returns.
   */
  function buildStressScenario(scenarioId, rawParams) {
    const p = normalizeParams(rawParams);
    const id = scenarioId || "chop";
    const dailyReturns = [];
    let days = 252;

    if (id === "chop") {
      // Alternating +2.8% / -2.7237% pairs so every 2 trading days 1x returns exactly to 1.0000
      days = 252;
      const up = 0.028;
      const down = 1 / (1 + up) - 1;
      for (let i = 0; i < days; i += 1) dailyReturns.push(i % 2 === 0 ? up : down);
    } else if (id === "vcrash") {
      // 1x falls -35% over 90 trading days with realistic swings, then rebounds +53.85% back to flat over 162 days
      days = 252;
      const downDays = 90;
      const upDays = days - downDays;
      const baseDown = Math.pow(0.65, 1 / downDays) - 1;
      const baseUp = Math.pow(1 / 0.65, 1 / upDays) - 1;
      for (let i = 0; i < downDays; i += 1) {
        const wave = Math.sin(i * 1.15) * 0.028 + Math.cos(i * 2.3) * 0.012;
        dailyReturns.push(baseDown + wave);
      }
      // Adjust final down day so trough lands cleanly at ~0.65
      let level = 1;
      for (let i = 0; i < downDays; i += 1) level *= 1 + dailyReturns[i];
      dailyReturns[downDays - 1] = (1 + dailyReturns[downDays - 1]) * (0.65 / level) - 1;
      level = 0.65;
      for (let i = 0; i < upDays; i += 1) {
        const wave = Math.cos(i * 0.95) * 0.02 + Math.sin(i * 2.1) * 0.008;
        dailyReturns.push(baseUp + wave);
        level *= 1 + dailyReturns[downDays + i];
      }
      dailyReturns[days - 1] = (1 + dailyReturns[days - 1]) * (1 / level) - 1;
    } else if (id === "bear") {
      // 1-year high-vol -30% drawdown under elevated borrowing rates
      days = 252;
      const base = Math.pow(0.7, 1 / days) - 1;
      let level = 1;
      for (let i = 0; i < days; i += 1) {
        const wave = Math.sin(i * 0.65) * 0.02 + Math.cos(i * 1.9) * 0.009;
        const r = base + wave;
        dailyReturns.push(r);
        level *= 1 + r;
      }
      dailyReturns[days - 1] = (1 + dailyReturns[days - 1]) * (0.7 / level) - 1;
    } else {
      // Smooth low-volatility +25% trend (shows positive compounding boost)
      days = 252;
      const base = Math.pow(1.25, 1 / days) - 1;
      let level = 1;
      for (let i = 0; i < days; i += 1) {
        const wave = Math.sin(i * 0.45) * 0.0035;
        const r = base + wave;
        dailyReturns.push(r);
        level *= 1 + r;
      }
      dailyReturns[days - 1] = (1 + dailyReturns[days - 1]) * (1.25 / level) - 1;
    }

    const curves = { 1: [p.initialCapital], 2: [p.initialCapital], 3: [p.initialCapital] };
    const maxDd = { 1: 0, 2: 0, 3: 0 };
    const peak = { 1: p.initialCapital, 2: p.initialCapital, 3: p.initialCapital };
    const dailyCost = {
      1: p.baseExpense / TRADING_DAYS_PER_YEAR,
      2: (p.riskFreeRate + p.leveragedExpense) / TRADING_DAYS_PER_YEAR,
      3: (2 * p.riskFreeRate + p.leveragedExpense) / TRADING_DAYS_PER_YEAR,
    };

    for (let i = 0; i < dailyReturns.length; i += 1) {
      const r = dailyReturns[i];
      for (const L of [1, 2, 3]) {
        const prev = curves[L][curves[L].length - 1];
        const rLev = L * r - dailyCost[L];
        const next = prev <= 0 || rLev <= -1 ? 0 : prev * (1 + rLev);
        curves[L].push(next);
        if (next > peak[L]) peak[L] = next;
        if (peak[L] > 0) {
          const dd = (peak[L] - next) / peak[L];
          if (dd > maxDd[L]) maxDd[L] = dd;
        }
      }
    }

    // Downsample to ~64 evenly spaced plot points while preserving start and exact end
    const stride = Math.max(1, Math.floor(days / 63));
    const sampledDays = [];
    const sampled = { 1: [], 2: [], 3: [] };
    for (let i = 0; i <= days; i += stride) {
      sampledDays.push(i);
      sampled[1].push(curves[1][i]);
      sampled[2].push(curves[2][i]);
      sampled[3].push(curves[3][i]);
    }
    if (sampledDays[sampledDays.length - 1] !== days) {
      sampledDays.push(days);
      sampled[1].push(curves[1][days]);
      sampled[2].push(curves[2][days]);
      sampled[3].push(curves[3][days]);
    }

    const ends = {};
    for (const L of [1, 2, 3]) {
      const endVal = curves[L][days];
      ends[L] = {
        endWealth: endVal,
        totalReturn: endVal / p.initialCapital - 1,
        maxDrawdown: maxDd[L],
      };
    }

    return {
      id,
      days,
      sampledDays,
      sampled,
      ends,
    };
  }

  return Object.freeze({
    TRADING_DAYS_PER_YEAR,
    PRESETS,
    STOCK_PROFILES,
    sanitizeTicker,
    buildTickerProfile,
    computeRealizedVol,
    normalizeParams,
    normalCdf,
    analyzeLeverageDrift,
    optimalLeverage,
    computeHorizonCurves,
    computeLeverageFrontier,
    runMonteCarlo,
    buildStressScenario,
  });
});
