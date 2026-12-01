"""Mount the Q0 controller in a personal layout: a tab-bar toggle plus a side-panel view."""
import copy

TOGGLE = "q0-toggle"
PANEL = "q0-agents"
LEGACY = "q0-control-panel"
KEY = "ctrl-q"
HOLIDAY = "q0-holiday"
TREE = "q0-holiday-tree"


def q0_keys(keys):
    """Bind ctrl-q to the panel toggle only while a Q0 layout shows; keep any existing choice."""
    result = copy.deepcopy(keys)
    for name in (PANEL, HOLIDAY):
        result.setdefault(f"layout:{name}", {}).setdefault(KEY, "q0-agents.toggle")
    return result


def owns(layout):
    """True when the layout already carries a Q0 mount (current or the old fixed column)."""
    def visit(node):
        return node.get("id") in (TOGGLE, LEGACY) or any(visit(c) for c in node.get("children", []))
    return visit(layout)


def find(node, id):
    if node.get("id") == id:
        return node, None
    for child in node.get("children", []):
        found, parent = find(child, id)
        if found:
            return found, parent or node
    return None, None


def q0_layout(layout):
    """Idempotently place the always-shown toggle (it hosts the runtime) and the panel view."""
    result = copy.deepcopy(layout)
    result["children"] = [c for c in result.get("children", []) if c.get("id") != LEGACY]
    body, _ = find(result, "panel-body")
    tabs, parent = find(result, "tabs")
    if body is None or tabs is None or parent is None:
        raise ValueError("Layout lacks the main tab bar or side panel; clone it from Herdr's main layout")
    if not any(c.get("id") == PANEL for c in body["children"]):
        body["children"].append({"id": PANEL, "type": "block",
                                 "content": {"mod": "q0-agents", "props": {"view": "panel"}}})
    if parent.get("id") != "tabs-row":
        row = {"id": "tabs-row", "type": "row", "size": tabs.pop("size", {"px": 42}), "resizable": False,
               "children": [tabs, {"id": TOGGLE, "type": "block", "content": {"mod": "q0-agents"},
                                   "size": {"px": 46}, "window_drag": True}]}
        parent["children"][parent["children"].index(tabs)] = row
    return result


def holiday_layout(layout):
    """The Q0 layout in a holiday-night look: its own theme, mono UI text, an ASCII tree in the sidebar."""
    result = q0_layout(layout)
    sidebar, _ = find(result, "sidebar")
    if sidebar is None:
        raise ValueError("Layout lacks the sidebar; clone it from Herdr's main layout")
    result.update({"theme": HOLIDAY, "ui_font": "JetBrains Mono", "preview": f"layouts/{HOLIDAY}.svg"})
    for id in (TOGGLE, PANEL):
        content = find(result, id)[0]["content"]
        content["props"] = {**content.get("props", {}), "style": "holiday"}
    find(result, TOGGLE)[0]["size"] = {"px": 84}  # Room for "[Q0] 9*".
    if find(result, TREE)[0] is None:
        children = sidebar["children"]
        at = next((i for i, c in enumerate(children) if c.get("id") == "sidebar-footer"), len(children))
        children.insert(at, {"id": TREE, "type": "block", "size": {"px": 175},
                             "content": {"mod": "q0-agents", "props": {"view": "tree", "style": "holiday"}}})
    return result
