import tempfile
import unittest
from pathlib import Path

from scripts.build_content_index import DocumentParser, ROOT, build_index, find_symbols, parse_article, table_levels


class ContentIndexTests(unittest.TestCase):
    def test_symbol_boundaries_and_aliases(self):
        self.assertEqual(find_symbols("NVDA上涨，美光和MU；ADVGO不是AVGOX，CPI不是C。"), ["C", "MU", "NVDA"])
        self.assertEqual(find_symbols("NVIDIA is here, GOOGL上涨，谷歌"), ["GOOGL"])

    def test_structured_levels_and_missing_cell(self):
        parser = DocumentParser()
        parser.feed('<article><table><tr><th>股票</th><th>第一支撑</th><th>第二支撑</th><th>压力</th></tr>'
                    '<tr><td><b>MU</b></td><td>750</td><td>745</td><td>765 / 796</td></tr>'
                    '<tr><td>NVDA</td><td>150</td><td>145</td><td>—</td></tr></table></article>')
        self.assertEqual(table_levels(parser.root), [
            {"symbol": "MU", "support": "750 · 745", "resistance": "765 / 796"},
            {"symbol": "NVDA", "support": "150 · 145", "resistance": None},
        ])

    def test_does_not_infer_ambiguous_levels(self):
        parser = DocumentParser()
        parser.feed('<article><p>NVDA 150 / 165</p><table><tr><th>股票</th><th>观察区间</th></tr>'
                    '<tr><td>NVDA</td><td>150 / 165</td></tr></table></article>')
        self.assertEqual(table_levels(parser.root), [])

    def test_parser_ignores_script_and_resolves_entities(self):
        parser = DocumentParser()
        parser.feed('<div>A &amp; B<br><strong>MU</strong><script>NVDA</script><style>AVGO</style></div>')
        self.assertEqual(parser.root.text(), "A & B MU")

    def test_article_metadata_and_date(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "2026-11-16-example.html"
            path.write_text('<html><head><title>示例 | Lemon 美股手记</title><meta name="description" content="摘要"></head>'
                            '<body><div class="meta"><span>作者：清濛</span><span>财报</span></div>'
                            '<article><p>MU财报与现金流</p></article></body></html>', encoding="utf-8")
            article = parse_article(path)
            self.assertEqual(article["date"], "2026-11-16")
            self.assertEqual(article["title"], "示例")
            self.assertEqual(article["tags"], ["财报"])
            self.assertEqual(article["symbols"], ["MU"])
            self.assertIn("earnings", article["topics"])

    def test_missing_article_fails_loudly(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "2026-11-16-empty.html"
            path.write_text("<html><p>Incomplete</p></html>", encoding="utf-8")
            with self.assertRaises(ValueError):
                parse_article(path)

    def test_real_index_is_complete_and_deterministic(self):
        index = build_index()
        self.assertEqual(index, build_index())
        paths = list((ROOT / "articles").glob("????-??-??-*.html"))
        self.assertEqual(index["articleCount"], len(paths))
        self.assertEqual(len({article["url"] for article in index["articles"]}), len(paths))
        self.assertEqual([article["date"] for article in index["articles"]], sorted((article["date"] for article in index["articles"]), reverse=True))
        for article in index["articles"]:
            self.assertTrue((ROOT / article["url"]).is_file())
            self.assertTrue(article["title"])
            self.assertGreaterEqual(article["readingMinutes"], 1)
        self.assertTrue(any(item["symbol"] == "SPX" for item in index["symbols"]))

    def test_ant_scenarios_are_not_historical_levels(self):
        article = parse_article(ROOT / "articles" / "2026-11-18-midweek-nvda-ant-ipo.html")
        self.assertIn("ANT", article["symbols"])
        self.assertEqual(len(article["levels"]), 6)
        self.assertFalse(any(level["symbol"] == "ANT" for level in article["levels"]))
        nvda = next(level for level in article["levels"] if level["symbol"] == "NVDA")
        self.assertEqual(nvda["support"], "148.8")
        self.assertEqual(nvda["resistance"], "155.5—160")
        self.assertEqual(article["date"], "2026-11-18")

    def test_thanksgiving_midweek_stock_levels(self):
        article = parse_article(ROOT / "articles" / "2026-11-25-thanksgiving-deep-v-ai-risk.html")
        self.assertEqual(article["date"], "2026-11-25")
        self.assertEqual(article["kind"], "周中总结")
        levels = {level["symbol"]: level for level in article["levels"]}
        self.assertEqual(set(levels), {"NVDA", "MU", "AMD", "COHR", "CRWV", "MSTR", "RGTI"})
        self.assertEqual(levels["MSTR"]["support"], "70.4、74.3")
        self.assertEqual(levels["RGTI"]["resistance"], "8.07、8.23")
        self.assertIn("COMEX", article["searchText"])
        self.assertIn("3,589 / 3,562", article["searchText"])

    def test_nov29_weekly_outlook_stock_levels_and_symbols(self):
        article = parse_article(ROOT / "articles" / "2026-11-29-rebound-or-bull-trap-week.html")
        self.assertEqual(article["date"], "2026-11-29")
        self.assertEqual(article["kind"], "周度剧本")
        self.assertEqual(article["title"], "美股下周指南：抄底的机会VS诱多？")
        levels = {level["symbol"]: level for level in article["levels"]}
        self.assertEqual(set(levels), {"NVDA", "MU", "MRVL", "COHR", "AMZN", "SNOW", "TSLA"})
        self.assertEqual(levels["NVDA"]["support"], "148.80 / 145.71")
        self.assertEqual(levels["NVDA"]["resistance"], "151.98 / 155.38")
        self.assertEqual(levels["SNOW"]["support"], "278.28 / 271.79")
        self.assertEqual(levels["TSLA"]["resistance"], "410.85 / 424.69")
        self.assertIn("GTLB", article["symbols"])
        self.assertIn("SNOW", article["symbols"])
        self.assertIn("SOXL", article["symbols"])
        self.assertIn("3630 / 3585 / 3515", article["searchText"])

    def test_dec02_midweek_article_levels_and_be_symbol(self):
        article = parse_article(ROOT / "articles" / "2026-12-02-midweek-flows-options-yields.html")
        self.assertEqual(article["date"], "2026-12-02")
        self.assertEqual(article["kind"], "周中总结")
        self.assertEqual(article["title"], "周中美股总结和悄悄流动的资金")
        levels = {level["symbol"]: level for level in article["levels"]}
        self.assertEqual(set(levels), {"NVDA"})
        self.assertEqual(levels["NVDA"]["support"], "150.5 / 149.2")
        self.assertEqual(levels["NVDA"]["resistance"], "152 / 153.4")
        for symbol in ("BE", "MRVL", "MU", "CRWV", "SNOW", "CRM", "QQQ", "SPY"):
            self.assertIn(symbol, article["symbols"])
        self.assertIn("3677", article["searchText"])
        self.assertIn("3760", article["searchText"])
        html = (ROOT / "articles" / "2026-12-02-midweek-flows-options-yields.html").read_text(encoding="utf-8")
        self.assertIn('href="../stock.html?symbol=BE"', html)

    def test_dec07_weekly_outlook_levels_and_symbols(self):
        article = parse_article(ROOT / "articles" / "2026-12-07-23h-trading-fomc-nvda-10q-week.html")
        self.assertEqual(article["date"], "2026-12-07")
        self.assertEqual(article["kind"], "周度剧本")
        levels = {level["symbol"]: level for level in article["levels"]}
        self.assertEqual(set(levels), {"NVDA", "AMD", "AVGO", "MU", "SNDK", "ORCL", "SPCX"})
        self.assertEqual(levels["NVDA"]["support"], "136.51、130.87、124.50")
        self.assertEqual(levels["SPCX"]["resistance"], "134.44、136.48、138.74")
        for symbol in ("FSLY", "SNPS", "LULU", "ADBE", "CIEN", "COST", "TSM", "MSFT"):
            self.assertIn(symbol, article["symbols"])
        html = (ROOT / "articles" / "2026-12-07-23h-trading-fomc-nvda-10q-week.html").read_text(encoding="utf-8")
        self.assertIn('href="../stock.html?symbol=SPCX"', html)
        self.assertNotIn('href="../index.html', html)

    def test_all_articles_use_shared_ui_shell(self):
        paths = sorted((ROOT / "articles").glob("????-??-??-*.html"))
        self.assertTrue(paths)
        for path in paths:
            html = path.read_text(encoding="utf-8")
            with self.subTest(article=path.name):
                self.assertIn('class="article-page"', html)
                self.assertIn('id="article-content"', html)
                self.assertIn('class="skip-link"', html)
                self.assertEqual(html.count("lemon-core.css"), 1)
                self.assertEqual(html.count("article-dark.css"), 1)
                self.assertEqual(html.count("article-ui.js"), 1)
                self.assertEqual(html.count('class="data-table"'), html.count('class="table-wrap"'))

    def test_home_dashboard_has_accessible_tab_structure(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('class="home-page"', html)
        self.assertIn('href="#main"', html)
        self.assertEqual(html.count('class="dashboard-tab"'), 5)
        self.assertEqual(html.count("data-dashboard-panel"), 5)
        for panel in ("risk-radar", "event-calendar", "stocks", "options-flow", "bitcoin"):
            self.assertIn(f'aria-controls="{panel}"', html)
            self.assertIn(f'id="{panel}" data-dashboard-panel', html)

    def test_seo_pages_sitemap_and_article_symbol_links(self):
        for page, expected_canonical in [
            ("index.html", "https://lemonhouse.app/"),
            ("archive.html", "https://lemonhouse.app/archive.html"),
            ("simulator.html", "https://lemonhouse.app/simulator.html"),
            ("about.html", "https://lemonhouse.app/about.html"),
        ]:
            html = (ROOT / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertIn(f'<link rel="canonical" href="{expected_canonical}" />', html)
                self.assertIn('property="og:title"', html)
                self.assertIn("application/ld+json", html)
                self.assertNotIn('href="index.html', html)
        stock_html = (ROOT / "stock.html").read_text(encoding="utf-8")
        self.assertNotIn('rel="canonical"', stock_html)
        self.assertIn('property="og:title"', stock_html)
        self.assertNotIn('href="index.html', stock_html)
        self.assertEqual(list(ROOT.glob(".tmp-*")), [])
        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        self.assertIn("https://lemonhouse.app/about.html", sitemap)
        self.assertIn("https://lemonhouse.app/simulator.html", sitemap)
        self.assertNotIn("<loc>https://lemonhouse.app/stock.html</loc>", sitemap)
        self.assertIn("https://lemonhouse.app/stock.html?symbol=NVDA", sitemap)
        self.assertIn("https://lemonhouse.app/stock.html?symbol=MU", sitemap)
        self.assertNotIn("stock.html?symbol=SPX", sitemap)
        latest = (ROOT / "articles" / "2026-11-29-rebound-or-bull-trap-week.html").read_text(encoding="utf-8")
        self.assertIn("<title>美股下周指南：抄底的机会VS诱多？（2026-11-29） | Lemon 美股手记</title>", latest)
        self.assertIn('href="../stock.html?symbol=NVDA"', latest)
        self.assertIn('href="../stock.html?symbol=SNOW"', latest)
        self.assertNotIn('href="../index.html', latest)


if __name__ == "__main__":
    unittest.main()
