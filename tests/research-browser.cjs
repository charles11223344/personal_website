const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright-core");

const root = path.resolve(__dirname, "..");
const content = JSON.parse(fs.readFileSync(path.join(root, "data/research.json"), "utf8"));
const stocks = JSON.parse(fs.readFileSync(path.join(root, "data/stocks.json"), "utf8"));
const calendar = require("node:vm").runInNewContext(fs.readFileSync(path.join(root, "market-calendar.js"), "utf8") + "; marketCalendarEvents");
const latestDate = content.latestArticleDate;
const artifacts = process.env.TEST_ARTIFACTS || path.join(os.tmpdir(), "lemon-research-tests");
const errors = [];
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const requested = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = path.resolve(root, "." + (requested === "/" ? "/index.html" : requested));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, buffer) => {
    if (error) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" }).end(buffer);
  });
});

(async () => {
  fs.mkdirSync(artifacts, { recursive: true });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const launchOptions = { headless: true };
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) launchOptions.executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  const browser = await chromium.launch(launchOptions);
  try {
    async function newPage(options = {}) {
      options.formRequests = [];
      const context = await browser.newContext({ viewport: options.viewport || { width: 1440, height: 1000 }, reducedMotion: "reduce" });
      const page = await context.newPage();
      page.on("pageerror", (error) => { errors.push(error.message); console.error("PAGE ERROR: " + error.message); });
      await page.clock.install({ time: new Date(latestDate + "T15:30:00Z") });
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === origin) {
          if (url.pathname === "/data/research.json" && options.failIndex) return route.fulfill({ status: 503, body: "Unavailable" });
          if (url.pathname === "/data/stocks.json" && options.failSnapshot) return route.fulfill({ status: 503, body: "Unavailable" });
          return route.continue();
        }
        if (url.hostname === "api.lemonhouse.app") {
          if (options.failQuote) return route.fulfill({ status: 503, body: "Unavailable" });
          const symbol = url.searchParams.get("symbols");
          if (options.quoteDelay) await new Promise((resolve) => setTimeout(resolve, options.quoteDelay(symbol)));
          return route.fulfill({ json: { updatedAt: "2026-11-16T15:31:00Z", symbols: symbol.split(",").map((symbol) => ({ symbol, currency: "USD", close: options.nullQuote ? null : symbol === "MU" ? 755 : 160.25, change: options.nullQuote ? null : 1.25, changePercent: options.nullQuote ? null : .79, quoteTime: "2026-11-16T15:29:00Z", session: "regular" })) } });
        }
        if (url.hostname === "formspree.io") {
          options.formRequests.push(route.request());
          if (options.formDelay) await new Promise((resolve) => setTimeout(resolve, options.formDelay));
          const status = options.formStatus || 200;
          return route.fulfill({ status, contentType: "application/json", body: status < 400 ? '{"ok":true}' : '{"error":"unavailable"}' });
        }
        return route.abort();
      });
      return { context, page, options };
    }

    const desktop = await newPage();
    const p = desktop.page;
    await p.goto(origin + "/archive.html");
    await p.locator(".article-row").first().waitFor();
    assert.equal(await p.locator(".article-row").count(), content.articleCount);
    assert.equal(await p.locator(".article-row h3 a").first().getAttribute("href"), content.articles[0].url);
    await p.screenshot({ path: path.join(artifacts, "archive-desktop.png"), fullPage: false });
    await p.locator("#query").fill("磷化铟");
    await p.waitForTimeout(250);
    assert.ok(await p.locator(".article-row").count() > 0);
    assert.ok(await p.locator(".article-row").count() < content.articleCount);
    assert.equal(new URL(p.url()).searchParams.get("q"), "磷化铟");
    await p.locator(".clear-button").click();
    await p.locator("#symbol-filter").selectOption("MU");
    await p.locator("#month-filter").selectOption("2026-11");
    await p.locator("#topic-filter").selectOption("macro");
    const expected = content.articles.filter((article) => article.symbols.includes("MU") && article.date.startsWith("2026-11") && article.topics.includes("macro"));
    assert.equal(await p.locator(".article-row").count(), expected.length);
    await p.locator("#sort-filter").selectOption("oldest");
    assert.equal(await p.locator(".article-row h3 a").first().getAttribute("href"), expected.at(-1).url);
    await p.reload();
    assert.equal(await p.locator("#symbol-filter").inputValue(), "MU");
    await p.locator(".article-row").first().waitFor();
    assert.equal(await p.locator(".article-row").count(), expected.length);
    await p.locator("#query").fill("does-not-exist-123");
    await p.waitForTimeout(250);
    assert.equal(await p.locator(".article-row").count(), 0);
    assert.match(await p.locator("#article-results").innerText(), /没有匹配/);
    await p.locator(".clear-button").click();
    assert.equal(await p.locator(".article-row").count(), content.articleCount);
    await p.locator("#symbol-filter").selectOption("NVDA");
    await p.goBack();
    assert.equal(await p.locator("#symbol-filter").inputValue(), "");
    await p.goForward();
    assert.equal(await p.locator("#symbol-filter").inputValue(), "NVDA");
    console.log("PASS archive search, combined filters, sort, no-results, deep links, back/forward");

    await p.goto(origin + "/stock.html?symbol=NVDA");
    await p.waitForFunction(() => document.getElementById("quote-status").textContent.includes("Worker"));
    assert.equal(await p.locator("#stock-title").innerText(), "NVDA");
    assert.equal(await p.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/stock.html?symbol=NVDA");
    assert.match(await p.locator('meta[name="description"]').getAttribute("content"), /NVDA/);
    assert.equal(await p.locator("#quote-price").innerText(), "$160.25");
    assert.match(await p.locator("#quote-time").innerText(), /10:29 ET/);
    const latestLevels = content.articles.find((article) => article.levels.some((level) => level.symbol === "NVDA"));
    assert.ok((await p.locator("#stock-levels").innerText()).includes(latestLevels.date));
    assert.ok((await p.locator("#stock-levels").innerText()).includes(latestLevels.levels.find((level) => level.symbol === "NVDA").support));
    const nextEarnings = calendar.find((event) => event.date >= latestDate && event.type === "财报" && (event.symbol === "NVDA" || event.tags.includes("NVDA")));
    assert.ok((await p.locator("#stock-events").innerText()).includes(nextEarnings ? nextEarnings.title : "暂未收录该标的"));
    assert.equal(await p.locator("#stock-timeline .article-row").count(), content.articles.filter((article) => article.symbols.includes("NVDA")).length);
    await p.screenshot({ path: path.join(artifacts, "stock-desktop.png"), fullPage: false });
    await p.locator("#stock-picker").selectOption("MU");
    await p.waitForFunction(() => document.getElementById("quote-price").textContent === "$755.00");
    assert.equal(await p.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/stock.html?symbol=MU");
    assert.match(await p.locator("#stock-events").innerText(), /MU 美光财报/);
    assert.doesNotMatch(await p.locator("#stock-events").innerText(), /NVDA 周二盘后/);
    await p.locator("#stock-picker").selectOption("SPX");
    assert.match(await p.locator("#stock-timeline").innerText(), /暂无相关文章/);
    assert.match(await p.locator("#stock-levels").innerText(), /暂无可明确/);
    await p.goto(origin + "/stock.html?symbol=%3Cscript%3E");
    await p.locator("#stock-picker:not([disabled])").waitFor();
    assert.match(await p.locator("#page-status").innerText(), /暂未收录标的/);
    assert.ok(await p.locator("#stock-content").isHidden());
    assert.equal(await p.locator('link[rel="canonical"]').count(), 0);
    assert.equal(await p.locator('meta[name="robots"][data-dynamic-robots]').getAttribute("content"), "noindex, follow");
    await p.locator("#stock-picker").selectOption("NVDA");
    await p.locator("#stock-content").waitFor();
    assert.equal(await p.locator('meta[name="robots"][data-dynamic-robots]').count(), 0);
    assert.equal(await p.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/stock.html?symbol=NVDA");
    console.log("PASS stock timeline, dated levels, matching earnings, missing data, unsupported symbol recovery");

    const failure = await newPage({ failQuote: true });
    await failure.page.goto(origin + "/stock.html?symbol=NVDA");
    await failure.page.waitForFunction(() => document.getElementById("quote-status").textContent.includes("暂不可用"));
    const saved = stocks.symbols.find((item) => item.symbol === "NVDA");
    assert.equal(await failure.page.locator("#quote-price").innerText(), "$" + saved.close.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const empty = await newPage({ nullQuote: true, failSnapshot: true });
    await empty.page.goto(origin + "/stock.html?symbol=NVDA");
    await empty.page.waitForFunction(() => document.getElementById("quote-status").textContent.includes("暂无可用"));
    assert.equal(await empty.page.locator("#quote-price").innerText(), "--");
    const retry = await newPage({ failIndex: true });
    await retry.page.goto(origin + "/archive.html");
    await retry.page.getByRole("button", { name: "重新加载" }).waitFor();
    retry.options.failIndex = false;
    await retry.page.getByRole("button", { name: "重新加载" }).click();
    await retry.page.locator(".article-row").first().waitFor();
    assert.equal(await retry.page.locator(".article-row").count(), content.articleCount);
    const race = await newPage({ quoteDelay: (symbol) => symbol === "NVDA" ? 600 : 10 });
    await race.page.goto(origin + "/stock.html?symbol=NVDA");
    await race.page.locator("#stock-picker:not([disabled])").waitFor();
    await race.page.locator("#stock-picker").selectOption("MU");
    await race.page.waitForTimeout(900);
    assert.equal(await race.page.locator("#quote-price").innerText(), "$755.00");
    console.log("PASS quote fallback, null-value rejection, index retry, stock-switch race");

    for (const width of [375, 768]) {
      const mobile = await newPage({ viewport: { width, height: 900 } });
      for (const filename of ["archive.html", "stock.html?symbol=NVDA"]) {
        await mobile.page.goto(origin + "/" + filename);
        await mobile.page.locator(filename.startsWith("archive") ? ".article-row" : "#stock-title").first().waitFor();
        assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), filename + " overflows at " + width);
        assert.equal(await mobile.page.locator(".brand img").evaluate((image) => image.complete && image.naturalWidth > 0), true);
        await mobile.page.screenshot({ path: path.join(artifacts, `${filename.startsWith("archive") ? "archive" : "stock"}-${width}.png`), fullPage: false });
      }
      await mobile.context.close();
    }

    const invalidContact = await newPage({ formStatus: 200, viewport: { width: 390, height: 844 } });
    await invalidContact.page.goto(origin + "/index.html#contact");
    const invalidEmail = invalidContact.page.getByLabel("你的邮箱");
    const invalidMessage = invalidContact.page.getByLabel("留言内容");
    assert.equal(await invalidEmail.getAttribute("maxlength"), "254");
    assert.equal(await invalidMessage.getAttribute("minlength"), "10");
    assert.equal(await invalidMessage.getAttribute("maxlength"), "2000");
    await invalidEmail.fill("reader@example.com");
    await invalidMessage.fill("123456789");
    await invalidContact.page.getByRole("button", { name: "发送留言" }).click();
    await invalidContact.page.waitForTimeout(150);
    assert.equal(invalidContact.options.formRequests.length, 0);
    assert.equal(await invalidMessage.evaluate((element) => element.checkValidity()), false);
    await invalidContact.context.close();

    const successfulContact = await newPage({ formStatus: 200, formDelay: 300 });
    await successfulContact.page.goto(origin + "/index.html#contact");
    const successUrl = successfulContact.page.url();
    await successfulContact.page.getByLabel("你的邮箱").fill("reader@example.com");
    await successfulContact.page.getByLabel("留言内容").fill("请分析下一期 NVDA 财报，谢谢。");
    await successfulContact.page.getByRole("button", { name: "发送留言" }).click();
    await successfulContact.page.getByRole("button", { name: "发送中…" }).waitFor();
    assert.equal(await successfulContact.page.getByRole("button", { name: "发送中…" }).isDisabled(), true);
    assert.equal(await successfulContact.page.getByLabel("你的邮箱").isDisabled(), true);
    assert.equal(await successfulContact.page.getByLabel("留言内容").isDisabled(), true);
    await successfulContact.page.locator("#contact-form").evaluate((form) => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    await successfulContact.page.waitForFunction(() => document.querySelector("[data-contact-status]").textContent.includes("留言已发送"));
    assert.equal(successfulContact.options.formRequests.length, 1);
    assert.equal(successfulContact.options.formRequests[0].method(), "POST");
    assert.equal(successfulContact.options.formRequests[0].headers().accept, "application/json");
    assert.match(successfulContact.options.formRequests[0].postData(), /name="email"/);
    assert.match(successfulContact.options.formRequests[0].postData(), /name="message"/);
    assert.equal(await successfulContact.page.getByLabel("你的邮箱").inputValue(), "");
    assert.equal(await successfulContact.page.getByLabel("留言内容").inputValue(), "");
    assert.equal(successfulContact.page.url(), successUrl);
    await successfulContact.context.close();

    const failedContact = await newPage({ formStatus: 500 });
    await failedContact.page.goto(origin + "/index.html#contact");
    await failedContact.page.getByLabel("你的邮箱").fill("reader@example.com");
    await failedContact.page.getByLabel("留言内容").fill("这是一条应该保留的失败测试留言。");
    await failedContact.page.getByRole("button", { name: "发送留言" }).click();
    await failedContact.page.waitForFunction(() => document.querySelector("[data-contact-status]").textContent.includes("暂时无法发送"));
    assert.equal(await failedContact.page.getByLabel("你的邮箱").inputValue(), "reader@example.com");
    assert.equal(await failedContact.page.getByLabel("留言内容").inputValue(), "这是一条应该保留的失败测试留言。");
    assert.equal(await failedContact.page.getByRole("button", { name: "发送留言" }).isEnabled(), true);
    assert.equal(failedContact.options.formRequests.length, 1);
    await failedContact.context.close();
    console.log("PASS contact form validation, pending state, duplicate prevention, success and failure flows");

    await p.goto(origin + "/index.html");
    await p.locator("#articles .article-card").first().waitFor();
    assert.equal(await p.locator("#articles .article-card:visible").count(), 7);
    assert.equal(await p.locator("#articles .article-card h3 a").first().getAttribute("href"), content.articles[0].url);
    assert.equal(await p.locator("#hero-latest-link").getAttribute("href"), content.articles[0].url);
    assert.equal(await p.locator("#hero-feature-date").innerText(), latestDate);
    assert.equal(await p.locator('.nav-links a[href="archive.html"]').count(), 1);
    assert.equal(await p.locator('.nav-links a[href="simulator.html"]').count(), 1);
    await p.locator(".wechat-qr-block").scrollIntoViewIfNeeded();
    await p.waitForFunction(() => {
      const image = document.querySelector(".wechat-qr-block img");
      return image && image.complete && image.naturalWidth > 0;
    });
    const homeQrBox = await p.locator(".wechat-qr-block img").boundingBox();
    assert.ok(homeQrBox && Math.abs(homeQrBox.width - homeQrBox.height) <= 2, `Homepage QR distorted: ${JSON.stringify(homeQrBox)}`);
    await p.locator(".wechat-qr-block").screenshot({ path: path.join(artifacts, "home-qr-fixed.png") });
    await p.setViewportSize({ width: 375, height: 1000 });
    await p.locator('.nav-toggle').click();
    assert.equal(await p.locator('.nav-toggle').getAttribute('aria-expanded'), 'true');
    assert.equal(await p.locator('.nav-links a:visible').count(), 7);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.nav-toggle').getAttribute('aria-expanded'), 'false');
    await p.setViewportSize({ width: 1440, height: 1000 });
    assert.equal(await p.locator('.dashboard-tab').count(), 5);
    assert.equal(await p.locator('[data-dashboard-panel]:not([hidden])').getAttribute('id'), 'risk-radar');
    await p.locator('#tab-stocks').click();
    assert.equal(await p.locator('[data-dashboard-panel]:not([hidden])').getAttribute('id'), 'stocks');
    await p.locator("#stocks").scrollIntoViewIfNeeded();
    await p.locator('#stock-grid a[href="stock.html?symbol=NVDA"]').waitFor();
    await p.locator('#tab-event-calendar').click();
    assert.equal(await p.locator('[data-dashboard-panel]:not([hidden])').getAttribute('id'), 'event-calendar');
    assert.ok(await p.locator("#calendar-grid").count() || await p.locator(".calendar-card").count());
    const upcoming = calendar.filter((event) => event.date >= latestDate);
    assert.equal(await p.locator("#calendar-grid .event-card").count(), upcoming.length);
    for (const event of upcoming) assert.ok((await p.locator("#calendar-grid").innerText()).includes(event.title));
    for (const width of [375, 1440]) {
      await p.setViewportSize({ width, height: 1000 });
      await p.locator("#event-calendar").scrollIntoViewIfNeeded();
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.locator(".calendar-board").screenshot({ path: path.join(artifacts, "calendar-1207-" + width + ".png") });
    }
    for (const [time, state, count] of [
      ["2026-12-07T15:00:00Z", "交易中", 11],
      ["2026-12-09T15:00:00Z", "交易中", 8],
      ["2026-12-10T21:30:00Z", "盘后交易", 5],
      ["2026-12-17T15:00:00Z", "交易中", 1],
    ]) {
      await p.clock.setFixedTime(new Date(time));
      await p.reload();
      await p.waitForFunction((expected) => document.getElementById("market-status-text").textContent === expected, state);
      assert.equal(await p.locator("#calendar-grid .event-card").count(), count);
    }
    console.log("PASS Dec 7 - Dec 17 market status, calendar rendering and expired-event filtering");
    for (const width of [375, 1440]) {
      await p.setViewportSize({ width, height: 1000 });
      await p.goto(origin + "/articles/2026-12-07-23h-trading-fomc-nvda-10q-week.html");
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await p.locator(".data-table tbody tr").count(), 7);
      if (width === 375) assert.ok(await p.locator(".table-wrap").evaluate((element) => element.scrollWidth > element.clientWidth));
      await p.locator(".qr-card").scrollIntoViewIfNeeded();
      await p.waitForFunction(() => {
        const image = document.querySelector(".qr-card img");
        return image && image.complete && image.naturalWidth > 0;
      });
      assert.equal(await p.locator('a[href="https://mp.weixin.qq.com/s/vddXKVv2KJEfPckHMzUMJQ"]').count(), 1);
      assert.equal(await p.locator('a.symbol-link[href="../stock.html?symbol=NVDA"]').count(), 1);
      assert.equal(await p.locator('a.symbol-link[href="../stock.html?symbol=SPCX"]').count(), 1);
      assert.equal(await p.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/articles/2026-12-07-23h-trading-fomc-nvda-10q-week.html");
      await p.screenshot({ path: path.join(artifacts, "article-1207-" + width + ".png"), fullPage: true });
    }
    for (const width of [375, 1440]) {
      await p.setViewportSize({ width, height: 1000 });
      await p.goto(origin + "/about.html");
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await p.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/about.html");
      await p.locator(".about-qr").scrollIntoViewIfNeeded();
      await p.waitForFunction(() => {
        const image = document.querySelector(".about-qr");
        return image && image.complete && image.naturalWidth > 0;
      });
      const aboutQrBox = await p.locator(".about-qr").boundingBox();
      assert.ok(aboutQrBox && Math.abs(aboutQrBox.width - aboutQrBox.height) <= 2, `About QR distorted at ${width}: ${JSON.stringify(aboutQrBox)}`);
    }
    console.log("PASS new article, original link, seven stock levels, QR image and canonical metadata");

    const i18nCtx = await newPage({ viewport: { width: 1440, height: 1000 } });
    const ip = i18nCtx.page;
    await ip.goto(origin + "/index.html");
    await ip.locator("#articles .article-card .article-meta").first().waitFor();
    assert.equal(await ip.evaluate(() => document.documentElement.lang), "zh-CN");
    const homeToggle = ip.locator("[data-lang-toggle]");
    await homeToggle.waitFor();
    const toggleBox = await homeToggle.boundingBox();
    assert.ok(toggleBox && toggleBox.x > 1000 && toggleBox.y < 80, `Toggle not in top-right: ${JSON.stringify(toggleBox)}`);
    await ip.screenshot({ path: path.join(artifacts, "home-zh-1440.png"), fullPage: false });
    await homeToggle.click();
    assert.equal(await ip.evaluate(() => document.documentElement.lang), "en");
    assert.equal(await ip.evaluate(() => localStorage.getItem("lemon-lang")), "en");
    assert.match(await ip.locator("h1").innerText(), /one checklist/i);
    assert.match(await ip.locator("#market-status-text").innerText(), /Market Open/);
    assert.match(await ip.locator("#hero-feature-levels").innerText(), /Support/);
    assert.match(await ip.locator("#articles .article-card").first().innerText(), /23-Hour US Trading/);
    assert.equal(await ip.locator("#articles .article-card:visible .lang-origin-badge").count(), 7);
    await ip.screenshot({ path: path.join(artifacts, "home-en-1440.png"), fullPage: false });
    await ip.locator("#tab-event-calendar").click();
    assert.match(await ip.locator("#calendar-grid").innerText(), /23-Hour US Equity Trading Launches/);
    for (const width of [1024, 768, 375]) {
      await ip.setViewportSize({ width, height: 900 });
      assert.ok(await ip.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `index.html EN overflows at ${width}`);
      assert.equal(await homeToggle.isVisible(), true);
    }
    await ip.evaluate(() => window.scrollTo(0, 0));
    await ip.screenshot({ path: path.join(artifacts, "home-en-375.png"), fullPage: false });

    await ip.setViewportSize({ width: 1440, height: 900 });
    await ip.goto(origin + "/archive.html");
    await ip.locator(".article-row").first().waitFor();
    assert.equal(await ip.evaluate(() => document.documentElement.lang), "en");
    assert.equal(await ip.locator("h1").innerText(), "Article Archive");
    assert.equal(await ip.locator("#archive-lang-notice").isVisible(), true);
    await ip.screenshot({ path: path.join(artifacts, "archive-en-1440.png"), fullPage: false });
    await ip.setViewportSize({ width: 375, height: 900 });
    assert.ok(await ip.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "archive.html EN overflows at 375");

    await ip.setViewportSize({ width: 1440, height: 900 });
    await ip.goto(origin + "/stock.html?symbol=NVDA");
    await ip.waitForFunction(() => document.getElementById("quote-status").textContent.includes("Source: Yahoo Finance"));
    assert.equal(await ip.locator("h1").innerText(), "Stock Research");
    assert.equal(await ip.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/stock.html?symbol=NVDA");
    assert.match(await ip.locator("#stock-levels").innerText(), /Support \/ Archived/);
    assert.equal(await ip.locator("#stock-lang-notice").isVisible(), true);
    await ip.setViewportSize({ width: 375, height: 900 });
    assert.ok(await ip.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "stock.html EN overflows at 375");

    await ip.setViewportSize({ width: 1440, height: 900 });
    await ip.goto(origin + "/about.html");
    assert.equal(await ip.locator("h1").innerText(), "About Lemon Market Notes");
    await ip.screenshot({ path: path.join(artifacts, "about-en-1440.png"), fullPage: false });
    await ip.setViewportSize({ width: 375, height: 900 });
    assert.ok(await ip.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "about.html EN overflows at 375");

    await ip.setViewportSize({ width: 1440, height: 900 });
    await ip.goto(origin + "/articles/2026-12-07-23h-trading-fomc-nvda-10q-week.html");
    assert.equal(await ip.evaluate(() => document.documentElement.lang), "en");
    assert.equal(await ip.locator(".article-lang-banner").isVisible(), true);
    assert.equal(await ip.locator(".site-header .nav-link").innerText(), "Archive");
    await ip.screenshot({ path: path.join(artifacts, "article-en-1440.png"), fullPage: false });
    await ip.setViewportSize({ width: 375, height: 900 });
    assert.ok(await ip.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "article EN overflows at 375");
    const artBrandBox = await ip.locator(".site-header .brand").boundingBox();
    const artActionsBox = await ip.locator(".site-header .article-header-actions").boundingBox();
    assert.ok(artBrandBox && artActionsBox && artBrandBox.x + artBrandBox.width <= artActionsBox.x + 1, `Article header overlaps at 375: ${JSON.stringify({ artBrandBox, artActionsBox })}`);
    await ip.screenshot({ path: path.join(artifacts, "article-en-375.png"), fullPage: false });

    // Toggle back to Chinese on article page and verify ?lang=en override on fresh context
    await ip.locator("[data-lang-toggle]").click();
    assert.equal(await ip.evaluate(() => document.documentElement.lang), "zh-CN");
    assert.equal(await ip.locator(".article-lang-banner").isVisible(), false);
    assert.equal(await ip.locator(".site-header .nav-link").innerText(), "返回文章归档");
    await i18nCtx.context.close();

    const queryLangCtx = await newPage({ viewport: { width: 1440, height: 900 } });
    await queryLangCtx.page.goto(origin + "/index.html?lang=en");
    assert.equal(await queryLangCtx.page.evaluate(() => document.documentElement.lang), "en");
    await queryLangCtx.page.locator("[data-lang-toggle]").click();
    assert.equal(await queryLangCtx.page.evaluate(() => document.documentElement.lang), "zh-CN");
    assert.equal(new URL(queryLangCtx.page.url()).searchParams.has("lang"), false);
    assert.match(await queryLangCtx.page.locator("h1").innerText(), /一张清单/);
    await queryLangCtx.context.close();
    console.log("PASS bilingual toggle, persistence, ?lang=en parameter, article notice, and responsive widths");

    const simCtx = await newPage({ viewport: { width: 1440, height: 1000 } });
    const sp = simCtx.page;
    await sp.goto(origin + "/simulator.html");
    await sp.locator("#compare-tbody tr").first().waitFor();
    assert.equal(await sp.locator('link[rel="canonical"]').getAttribute("href"), "https://lemonhouse.app/simulator.html");
    assert.equal(await sp.locator("#compare-tbody tr").count(), 3);
    assert.ok((await sp.locator("#svg-cagr-cone path").count()) >= 3);
    assert.ok((await sp.locator("#svg-wealth-cone path").count()) >= 4);
    assert.ok((await sp.locator("#svg-frontier path").count()) >= 1);
    assert.ok((await sp.locator("#svg-stress path").count()) >= 3);
    await sp.screenshot({ path: path.join(artifacts, "simulator-zh-1440.png"), fullPage: true });
    // Preset switching, paradox leverage switch, scale switch, stress switch, re-roll
    await sp.locator('[data-preset="soxl"]').click();
    assert.match(await sp.locator("#compare-tbody").innerText(), /SOXL/);
    assert.match(await sp.locator("#verdict-title").innerText(), /3x/);
    await sp.locator('[data-paradox-lev="1"]').click();
    assert.equal(await sp.locator('[data-paradox-lev="1"]').getAttribute("aria-pressed"), "true");
    await sp.locator('[data-scale="linear"]').click();
    assert.equal(await sp.locator('[data-scale="linear"]').getAttribute("aria-pressed"), "true");
    await sp.locator('[data-stress="vcrash"]').click();
    assert.match(await sp.locator("#stress-desc").innerText(), /深 V/);
    // Bilingual switch on simulator
    await sp.locator("[data-lang-toggle]").click();
    assert.equal(await sp.evaluate(() => document.documentElement.lang), "en");
    assert.match(await sp.locator("h1").innerText(), /Leveraged ETF/i);
    assert.match(await sp.locator("#stress-desc").innerText(), /V-shaped crash/i);
    assert.equal(await sp.locator("#compare-tbody tr").count(), 3);
    await sp.evaluate(() => window.scrollTo(0, 0));
    await sp.screenshot({ path: path.join(artifacts, "simulator-en-1440.png"), fullPage: true });
    // Mobile responsive overflow check
    for (const width of [1024, 768, 375]) {
      await sp.setViewportSize({ width, height: 900 });
      assert.ok(await sp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `simulator.html EN overflows at ${width}`);
    }
    await sp.evaluate(() => window.scrollTo(0, 0));
    await sp.screenshot({ path: path.join(artifacts, "simulator-en-375.png"), fullPage: false });
    // Deep link URL parameter hydration
    await sp.setViewportSize({ width: 1440, height: 900 });
    await sp.goto(origin + "/simulator.html?preset=spy&years=15&vol=20&rf=5&dca=200&lang=en");
    await sp.locator("#compare-tbody tr").first().waitFor();
    assert.equal(await sp.locator("#out-years").innerText(), "15 yrs");
    assert.equal(await sp.locator("#out-dca").innerText(), "$200");
    await simCtx.context.close();
    console.log("PASS leveraged ETF simulator charts, presets, stress lab, URL hydration, bilingual toggle, responsive widths");

    assert.deepEqual(errors, []);
    console.log("PASS responsive layouts, brand assets, homepage featured list and stock links; no JS errors");
    console.log("Screenshots: " + artifacts);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => { console.error(error); server.close(); process.exitCode = 1; });
