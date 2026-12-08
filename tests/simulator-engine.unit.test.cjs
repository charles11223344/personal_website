const test = require("node:test");
const assert = require("node:assert/strict");

const engine = require("../simulator-engine.js");

test("normalCdf returns accurate standard normal probabilities", () => {
  assert.ok(Math.abs(engine.normalCdf(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(engine.normalCdf(1.959964) - 0.975) < 1e-5);
  assert.ok(Math.abs(engine.normalCdf(-1.281552) - 0.1) < 1e-5);
  assert.equal(engine.normalCdf(Infinity), 1);
  assert.equal(engine.normalCdf(-Infinity), 0);
});

test("analyzeLeverageDrift decomposes gross return, borrowing, fees, and volatility drag", () => {
  const d3 = engine.analyzeLeverageDrift(
    { annualReturn: 0.12, annualVol: 0.3, riskFreeRate: 0.05, leveragedExpense: 0.01 },
    3,
  );
  assert.ok(Math.abs(d3.grossReturn - 0.36) < 1e-12);
  assert.ok(Math.abs(d3.borrowingDrag - 0.1) < 1e-12);
  assert.ok(Math.abs(d3.feeDrag - 0.01) < 1e-12);
  // 0.5 * 9 * 0.09 = 0.405
  assert.ok(Math.abs(d3.totalVolDrag - 0.405) < 1e-12);
  // Excess over 3x unleveraged drag: 0.5 * 3 * 2 * 0.09 = 0.27
  assert.ok(Math.abs(d3.excessVolDrag - 0.27) < 1e-12);
  assert.ok(Math.abs(d3.logDrift - (0.36 - 0.1 - 0.01 - 0.405)) < 1e-12);
  assert.ok(d3.medianCagr < 0, "3x at 30% vol and 5% rf should have negative median CAGR");
});

test("optimalLeverage matches continuous-time Kelly formula and maximizes frontier", () => {
  const params = { annualReturn: 0.13, annualVol: 0.25, riskFreeRate: 0.04, baseExpense: 0, leveragedExpense: 0 };
  const lStar = engine.optimalLeverage(params);
  assert.ok(Math.abs(lStar - (0.13 - 0.04) / (0.25 * 0.25)) < 1e-12);
  const frontier = engine.computeLeverageFrontier(params, 4);
  const best = frontier.reduce((acc, pt) => (pt.logDrift > acc.logDrift ? pt : acc), frontier[0]);
  assert.ok(Math.abs(best.leverage - lStar) <= 0.11);
});

test("computeHorizonCurves demonstrates Time Diversification Paradox", () => {
  const series = engine.computeHorizonCurves(
    { initialCapital: 10000, years: 20, annualReturn: 0.1, annualVol: 0.18, riskFreeRate: 0.04, baseExpense: 0.001 },
    1,
  );
  assert.equal(series.length, 20);
  const y1 = series[0];
  const y20 = series[19];
  // Annualized spread shrinks while terminal dollar spread expands dramatically
  assert.ok(y20.cagrLogStd < y1.cagrLogStd * 0.25);
  assert.ok(y20.cagrSpread < y1.cagrSpread);
  assert.ok(y20.wealthStd > y1.wealthStd * 5);
  assert.ok(y20.wealthSpread > y1.wealthSpread * 5);
});

test("runMonteCarlo is deterministic for a fixed seed and handles zero volatility exactly", () => {
  const params = {
    initialCapital: 10000,
    monthlyContribution: 0,
    years: 5,
    annualReturn: 0.1,
    annualVol: 0.0,
    riskFreeRate: 0.04,
    baseExpense: 0,
    leveragedExpense: 0,
    paths: 100,
    seed: 42,
  };
  const zeroVol = engine.runMonteCarlo(params);
  const expected1x = 10000 * Math.exp(0.1 * 5);
  assert.ok(Math.abs(zeroVol.summary[1].p50 - expected1x) / expected1x < 0.002);
  assert.equal(zeroVol.summary[1].probLoss, 0);

  const stochasticA = engine.runMonteCarlo({ ...params, annualVol: 0.25, paths: 300, seed: 999 });
  const stochasticB = engine.runMonteCarlo({ ...params, annualVol: 0.25, paths: 300, seed: 999 });
  assert.deepEqual(stochasticA.summary[3].p50, stochasticB.summary[3].p50);
  assert.equal(stochasticA.samplePaths.length, 5);
  assert.ok(stochasticA.summary[3].medianMaxDrawdown > stochasticA.summary[1].medianMaxDrawdown);
});

test("runMonteCarlo tracks DCA total contributions accurately", () => {
  const res = engine.runMonteCarlo({
    initialCapital: 5000,
    monthlyContribution: 500,
    years: 4,
    annualReturn: 0.08,
    annualVol: 0.15,
    paths: 150,
    seed: 123,
  });
  assert.equal(res.totalContributed, 5000 + 500 * 12 * 4);
  assert.equal(res.yearlyFans[1][3].invested, 5000 + 500 * 12 * 4);
});

test("stress scenarios show chop/V-crash decay and smooth-bull boost", () => {
  const zeroFee = { initialCapital: 10000, riskFreeRate: 0.045, baseExpense: 0, leveragedExpense: 0 };
  const chop = engine.buildStressScenario("chop", zeroFee);
  assert.ok(Math.abs(chop.ends[1].totalReturn) < 1e-6);
  assert.ok(chop.ends[2].totalReturn < -0.05);
  assert.ok(chop.ends[3].totalReturn < chop.ends[2].totalReturn);

  const vcrash = engine.buildStressScenario("vcrash", zeroFee);
  assert.ok(Math.abs(vcrash.ends[1].totalReturn) < 1e-4);
  assert.ok(vcrash.ends[3].totalReturn < -0.2);

  const bull = engine.buildStressScenario("bull", { initialCapital: 10000, riskFreeRate: 0.02, baseExpense: 0, leveragedExpense: 0 });
  assert.ok(Math.abs(bull.ends[1].totalReturn - 0.25) < 1e-4);
  assert.ok(bull.ends[3].totalReturn > 0.75, "Low-vol smooth bull should compound above naive 3x25%");

  const bear = engine.buildStressScenario("bear", zeroFee);
  assert.ok(Math.abs(bear.ends[1].totalReturn + 0.3) < 1e-4);
  assert.ok(bear.ends[3].totalReturn < bear.ends[2].totalReturn);
  assert.ok(bear.ends[3].maxDrawdown > 0.6);
});

test("computeHorizonCurves supports leveraged underperformance prob and zero-vol edge cases", () => {
  const levSeries = engine.computeHorizonCurves(
    { initialCapital: 10000, years: 5, annualReturn: 0.12, annualVol: 0.32, riskFreeRate: 0.05 },
    3,
  );
  assert.ok(levSeries[4].probUnderperform1x > 0.5);
  assert.ok(levSeries[4].probLoss > 0 && levSeries[4].probLoss < 1);

  assert.equal(engine.optimalLeverage({ annualReturn: 0.1, annualVol: 0, riskFreeRate: 0.04 }), Infinity);
  assert.equal(engine.optimalLeverage({ annualReturn: 0.02, annualVol: 0, riskFreeRate: 0.04 }), 0);

  const longHorizon = engine.runMonteCarlo({ years: 15, annualVol: 0.2, paths: 100, seed: 7 });
  assert.equal(longHorizon.stepsPerYear, 126);
});

test("normalizeParams clamps out-of-range inputs safely", () => {
  const p = engine.normalizeParams({ initialCapital: -50, years: 99, annualVol: 9, riskFreeRate: -1, seed: "bad" });
  assert.equal(p.initialCapital, 100);
  assert.equal(p.years, 30);
  assert.equal(p.annualVol, 1.2);
  assert.equal(p.riskFreeRate, 0);
  assert.equal(p.seed, 20261207);
});
