"""Mount the Q0 controller in a personal layout: a tab-bar toggle plus a side-panel view."""
import copy

TOGGLE = "q0-toggle"
PANEL = "q0-agents"
LEGACY = "q0-control-panel"
KEY = "ctrl-q"


def q0_keys(keys):
    """Bind ctrl-q to the panel toggle only while the Q0 layout shows; keep any existing choice."""
    result = copy.deepcopy(keys)
    result.setdefault(f"layout:{PANEL}", {}).setdefault(KEY, "q0-agents.toggle")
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
