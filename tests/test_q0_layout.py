import unittest
from q0_layout import HOLIDAY, PANEL, TOGGLE, TREE, find, holiday_layout, owns, q0_keys, q0_layout


def main_layout(*extra):
    return {"id": "root", "type": "row", "children": [
        {"id": "sidebar", "type": "column", "children": [
            {"id": "sidebar-lists", "type": "column", "children": []},
            {"id": "sidebar-footer", "type": "block", "content": {"mod": "workspace-chrome"}}]},
        {"id": "work", "type": "column", "children": [
            {"id": "tabs", "type": "block", "content": {"mod": "tabs"}, "size": {"px": 42}, "window_drag": True},
            {"id": "work-body", "type": "row", "children": [
                {"id": "main", "type": "block", "content": {"tab": "active"}},
                {"id": "panel", "type": "column", "hidden": True, "children": [
                    {"id": "panel-body", "type": "stack", "active": "files", "children": [
                        {"id": "files", "type": "block", "content": {"mod": "files"}},
                        {"id": "changes", "type": "block", "content": {"mod": "changes"}}]}]}]}]},
        *extra]}


class Q0LayoutTests(unittest.TestCase):
    def test_legacy_fixed_column_becomes_tab_bar_toggle_and_side_panel(self):
        legacy = main_layout({"id": "q0-control-panel", "type": "block", "content": {"mod": "q0-agents"}})
        self.assertTrue(owns(legacy))
        result = q0_layout(legacy)
        self.assertIsNone(find(result, "q0-control-panel")[0])
        body, _ = find(result, "panel-body")
        self.assertEqual([c["id"] for c in body["children"]], ["files", "changes", PANEL])
        self.assertEqual(body["children"][-1]["content"], {"mod": "q0-agents", "props": {"view": "panel"}})
        self.assertEqual(body["active"], "files")
        row, work = find(result, "tabs-row")
        self.assertEqual(work["id"], "work")
        self.assertEqual(row["size"], {"px": 42})
        self.assertEqual([c["id"] for c in row["children"]], ["tabs", TOGGLE])
        self.assertNotIn("size", row["children"][0])  # Tabs take what the toggle leaves.
        self.assertEqual(row["children"][1]["content"], {"mod": "q0-agents"})  # Runtime copy, always shown.
        self.assertTrue(find(result, "panel")[0]["hidden"])
        self.assertTrue(owns(result))
        self.assertEqual(q0_layout(result), result)
        self.assertIn({"id": "q0-control-panel", "type": "block", "content": {"mod": "q0-agents"}},
                      legacy["children"])  # Input untouched.

    def test_unrelated_layout_is_not_owned_and_unknown_shape_fails_closed(self):
        self.assertFalse(owns(main_layout()))
        with self.assertRaisesRegex(ValueError, "tab bar or side panel"):
            q0_layout({"id": "root", "children": []})

    def test_ctrl_q_binding_is_scoped_to_q0_layouts_and_respects_existing_choice(self):
        keys = {"global": {"cmd-b": "layout.toggle:sidebar"}}
        result = q0_keys(keys)
        self.assertEqual(result["layout:q0-agents"], {"ctrl-q": "q0-agents.toggle"})
        self.assertEqual(result[f"layout:{HOLIDAY}"], {"ctrl-q": "q0-agents.toggle"})
        self.assertEqual(result["global"], keys["global"])
        self.assertNotIn("layout:q0-agents", keys)
        self.assertEqual(q0_keys(result), result)
        mine = {"layout:q0-agents": {"ctrl-q": "terminal"}, f"layout:{HOLIDAY}": {"ctrl-q": "terminal"}}
        self.assertEqual(q0_keys(mine), mine)

    def test_holiday_variant_keeps_q0_controls_and_adds_theme_and_tree(self):
        q0 = q0_layout(main_layout())
        result = holiday_layout(q0)
        self.assertEqual((result["theme"], result["ui_font"]), (HOLIDAY, "JetBrains Mono"))
        self.assertNotIn("theme", q0)  # The everyday layout keeps the person's theme.
        sidebar, _ = find(result, "sidebar")
        self.assertEqual([c["id"] for c in sidebar["children"]], ["sidebar-lists", TREE, "sidebar-footer"])
        self.assertEqual(find(result, TREE)[0]["content"]["props"], {"view": "tree", "style": "holiday"})
        # Runtime toggle still mounted (keypad keeps working); both Q0 copies get the holiday style.
        self.assertEqual(find(result, TOGGLE)[0]["content"], {"mod": "q0-agents", "props": {"style": "holiday"}})
        self.assertEqual(find(result, TOGGLE)[0]["size"], {"px": 84})
        self.assertEqual(find(result, PANEL)[0]["content"]["props"], {"view": "panel", "style": "holiday"})
        self.assertEqual(holiday_layout(result), result)
        with self.assertRaisesRegex(ValueError, "sidebar"):
            holiday_layout({"id": "root", "children": [c for c in main_layout()["children"] if c["id"] != "sidebar"]})


if __name__ == "__main__":
    unittest.main()
