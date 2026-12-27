import unittest
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path


class Homepage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = Counter()
        self.picks = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if "id" in attributes:
            self.ids[attributes["id"]] += 1
        if tag == "a" and "data-arcade-pick" in attributes:
            self.picks.append(attributes)


class DailyPickTest(unittest.TestCase):
    def test_each_visible_part_is_named_once(self):
        page = Homepage()
        homepage = Path(__file__).resolve().parents[2] / "index.html"
        page.feed(homepage.read_text(encoding="utf-8"))
        page.close()
        self.assertEqual(len(page.picks), 1)
        pick = page.picks[0]
        names = pick.get("aria-labelledby", "").split()
        self.assertEqual(names, ["pick-label", "pick-game", "pick-task", "pick-badge", "pick-action"])
        for name in names:
            self.assertEqual(page.ids[name], 1, f"Expected one element with id={name}")
        descriptions = pick.get("aria-describedby", "").split()
        self.assertEqual([name for name in descriptions if name in names], [])


if __name__ == "__main__":
    unittest.main()
