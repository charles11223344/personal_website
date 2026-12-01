import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]


class ContactFormParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_contact_form = False
        self.form = None
        self.controls = {}
        self.label_targets = set()
        self.status = None
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "form" and attributes.get("id") == "contact-form":
            self.in_contact_form = True
            self.form = attributes
        if tag == "script" and attributes.get("src"):
            self.scripts.append(attributes["src"])
        if not self.in_contact_form:
            return
        if tag == "label" and attributes.get("for"):
            self.label_targets.add(attributes["for"])
        if tag in {"input", "textarea"} and attributes.get("name"):
            self.controls[attributes["name"]] = attributes
        if "data-contact-status" in attributes:
            self.status = attributes

    def handle_endtag(self, tag):
        if tag == "form" and self.in_contact_form:
            self.in_contact_form = False


class ContactFormMarkupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parser = ContactFormParser()
        cls.parser.feed((ROOT / "index.html").read_text(encoding="utf-8"))

    def test_form_preserves_https_formspree_endpoint(self):
        form = self.parser.form
        self.assertIsNotNone(form)
        endpoint = urlparse(form["action"])
        self.assertEqual(endpoint.scheme, "https")
        self.assertEqual(endpoint.hostname, "formspree.io")
        self.assertEqual(endpoint.path, "/f/xwpbgzna")
        self.assertEqual(form["method"].lower(), "post")

    def test_fields_have_visible_labels_and_boundary_constraints(self):
        email = self.parser.controls["email"]
        message = self.parser.controls["message"]
        self.assertIn(email["id"], self.parser.label_targets)
        self.assertIn(message["id"], self.parser.label_targets)
        self.assertEqual(email["type"], "email")
        self.assertEqual(email["maxlength"], "254")
        self.assertEqual(email["autocomplete"], "email")
        self.assertIn("required", email)
        self.assertEqual(message["minlength"], "10")
        self.assertEqual(message["maxlength"], "2000")
        self.assertIn("required", message)

    def test_form_has_accessible_live_status(self):
        status = self.parser.status
        self.assertIsNotNone(status)
        self.assertEqual(status["role"], "status")
        self.assertEqual(status["aria-live"], "polite")
        self.assertEqual(status["aria-atomic"], "true")

    def test_contact_controller_loads_before_home_bootstrap(self):
        self.assertIn("contact-form.js?v=20261130d", self.parser.scripts)
        self.assertIn("home.js?v=20261130d", self.parser.scripts)
        self.assertLess(
            self.parser.scripts.index("contact-form.js?v=20261130d"),
            self.parser.scripts.index("home.js?v=20261130d"),
        )


if __name__ == "__main__":
    unittest.main()
