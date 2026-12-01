import unittest
from q0_layout import ART, PANEL, STYLES, TOGGLE, find, mount, owns, q0_keys, q0_layout, styled_layout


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
        for name in ("q0-agents", "q0-holiday", "q0-nativity"):
            self.assertEqual(result[f"layout:{name}"], {"ctrl-q": "q0-agents.toggle"})
        self.assertEqual(result["global"], keys["global"])
        self.assertNotIn("layout:q0-agents", keys)
        self.assertEqual(q0_keys(result), result)
        mine = {f"layout:q0-{s}": {"ctrl-q": "terminal"} for s in ("agents", *STYLES)}
        self.assertEqual(q0_keys(mine), mine)
        self.assertEqual(q0_keys({}, ["board"])["layout:board"], {"ctrl-q": "q0-agents.toggle"})

    def test_mount_floats_the_toggle_in_layouts_without_tab_bar_and_side_panel(self):
        board = {"id": "root", "type": "column", "children": [
            {"id": "board-header", "type": "block", "content": {"mod": "board", "props": {"role": "header"}}},
            {"id": "live-terminals", "type": "block", "content": {"tab": "active"}}]}
        result = mount(board)
        self.assertEqual(result["floating"], [{"id": TOGGLE, "content": {"mod": "q0-agents"}, "edge": "bottom", "align": "end"}])
        self.assertEqual(result["children"], board["children"])  # The layout itself is untouched.
        self.assertNotIn("floating", board)
        self.assertTrue(owns(result))
        self.assertEqual(mount(result), result)
        self.assertEqual(mount(main_layout()), q0_layout(main_layout()))  # Main clones get tab bar + side panel.

    def test_seasonal_variants_keep_q0_controls_and_add_theme_and_art(self):
        q0 = q0_layout(main_layout())
        self.assertEqual(STYLES, ("holiday", "nativity"))
        for style in STYLES:
            result = styled_layout(q0, style)
            self.assertEqual((result["theme"], result["ui_font"]), (f"q0-{style}", "JetBrains Mono"))
            sidebar, _ = find(result, "sidebar")
            self.assertEqual([c["id"] for c in sidebar["children"]], ["sidebar-lists", ART, "sidebar-footer"])
            self.assertEqual(find(result, ART)[0]["content"]["props"], {"view": "art", "style": style})
            # Runtime toggle still mounted (keypad keeps working); both Q0 copies get the style.
            self.assertEqual(find(result, TOGGLE)[0]["content"], {"mod": "q0-agents", "props": {"style": style}})
            self.assertEqual(find(result, TOGGLE)[0]["size"], {"px": 84})
            self.assertEqual(find(result, PANEL)[0]["content"]["props"], {"view": "panel", "style": style})
            self.assertEqual(styled_layout(result, style), result)
            self.assertTrue(owns(result))
        self.assertNotIn("theme", q0)  # The everyday layout keeps the person's theme.
        with self.assertRaisesRegex(ValueError, "sidebar"):
            styled_layout({"id": "root", "children": [c for c in main_layout()["children"] if c["id"] != "sidebar"]},
                          "nativity")


if __name__ == "__main__":
    unittest.main()
