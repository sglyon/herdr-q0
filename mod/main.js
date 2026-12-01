import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, machines, focused, theme, shared, setShared, appHome, nextCommand, run, notify, readTextFile, writeTextFile, exec, props, layout, openOverlay, closeOverlay, placement } from "herdr";
import { STORE, assignments, candidates, snapshot, assign, reconcile, nextRevision } from "./model.js";

const STATUS = "q0-agents.status";
const PANEL = "q0-agents"; // Child id in the layout's panel-body stack, beside Files and Changes.
const LABEL = { off: "Unassigned", idle: "Idle", working: "Working", done: "Unread", blocked: "Needs you", error: "Error", unavailable: "Unavailable" };

// Seasonal looks (props().style) for the q0-holiday and q0-nativity layouts. In each art grid the
// digits are keys 1–9, drawn by ornament() and lit like the keypad; paint() colors every other glyph.
// All rows of one art share a width so the mono glyphs stay aligned.
const twinkle = (t, n) => ({ color: t.muted, loop: { from: 0.15, to: 0.9, period: 1900 + 700 * (n % 4) } });
const STYLES = {
  holiday: {
    subtitle: () => `{:year ${new Date().getFullYear()}}`,
    link: "ansi2", hover: "ansi10", heading: "ansi10", sub: "ansi2",
    glyphs: "o@Oo@Oo@O",
    art: [
      " .   '       *        .   '",
      "   '        >1<      .     ",
      " .         >>2<<         ' ",
      "          >3<<>4<     .    ",
      "  '      >>5<<>6<<      .  ",
      "        >7<>>8<<>9<        ",
      " _oO_       |||       _Oo_ ",
      " |_|_|      |||      |_|_| ",
      "~~~~~~~~~~~~~~~~~~~~~~~~~~~",
    ],
    // A green tree between a red and a gold present, under a twinkling sky.
    paint(ch, row, col, t) {
      if (col < 7 || col >= 20) {
        const side = col >= 20 ? 1 : 0;
        if (ch === "." || ch === "'") return twinkle(t, row + col);
        if (ch === "~") return { color: t.dim };
        return { color: "oO".includes(ch) ? (side ? t.ansi2 : t.done) : side ? t.done : t.ansi1 };
      }
      if (ch === "*") return { color: t.done, loop: { from: 0.55, to: 1, period: 1800 } };
      if (ch === "|") return { color: t.ansi3, opacity: 0.55 };
      if (ch === "~") return { color: t.dim };
      return { color: (col - 7) % 2 ? t.ansi2 : t.ansi10 };
    },
  },
  nativity: {
    subtitle: () => "Gloria in excelsis Deo",
    link: "accent", hover: "foreground", heading: "accent", sub: "muted",
    glyphs: "*********",
    art: [
      " 1    .       \\ | /    .      2  ",
      "  _     3    -- * --    4    .   ",
      " \\o/     5    / | \\        6   . ",
      " /_\\ .     .    |    7           ",
      "        8       |  .         9   ",
      "       ________/ \\________       ",
      "      /         |         \\      ",
      " o ? /     o    |    o     \\     ",
      "/|\\| |    /|\\  (o)  /|\\    | o@@@",
      "/ \\| |    /_\\  [=]  /_\\    |  ' '",
      "_________________________________",
    ],
    // The Star of Bethlehem over the stable, its light falling on the manger: Mary in blue, the child,
    // Joseph; an angel above the shepherd and his crook on the left, a sheep on the right.
    paint(ch, row, col, t) {
      if (ch === ".") return twinkle(t, row + col);
      if (row <= 2 && col >= 13 && col <= 19)
        return ch === "*" ? { color: t.done, loop: { from: 0.7, to: 1, period: 2400 } } : { color: t.done, opacity: 0.6 };
      if (ch === "|" && col === 16) return { color: t.done, opacity: 0.35 };
      if (row <= 3 && col <= 3) return row === 1 ? { color: t.done } : { color: t.ansi15, opacity: 0.9 };
      if (row === 8 && col >= 15 && col <= 17) return { color: ch === "o" ? t.ansi15 : t.done };
      if (row === 9 && col >= 15 && col <= 17) return { color: t.ansi3 };
      if (row >= 7 && row <= 9 && col >= 10 && col <= 12) return { color: t.ansi4 };
      if (row >= 7 && row <= 9 && col >= 20 && col <= 22) return { color: t.ansi3, opacity: 0.85 };
      if (row >= 7 && row <= 9 && col <= 2) return { color: t.ansi6 };
      if (row >= 7 && row <= 9 && col === 3) return { color: t.ansi3, opacity: 0.75 };
      if (row >= 8 && row <= 9 && col >= 29) return ch === "@" ? { color: t.ansi15, opacity: 0.9 } : { color: t.muted };
      return { color: t.ansi3, opacity: 0.5 };
    },
  },
};

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

function panelOpen() {
  const root = layout(), panel = find(root, "panel"), body = find(root, "panel-body");
  return Boolean(panel && !panel.hidden && body?.active === PANEL);
}

const DIALOG = "q0-agents.dialog"; // Open panel dialog's overlay id, for layouts without a side panel.

// Mirrors the tab bar's Files/Changes buttons: select our stack child and show the panel, or hide it.
// Layouts without that side panel (e.g. Board) show the panel as a dialog instead.
function togglePanel(style) {
  if (!find(find(layout(), "panel-body"), PANEL)) {
    const open = shared(DIALOG);
    if (open) { closeOverlay(open); setShared(DIALOG, null); }
    else setShared(DIALOG, openOverlay({ mod: "q0-agents", kind: "dialog", width: 420, height: 0.85, props: { view: "panel", style } }));
  } else if (panelOpen()) run("layout.hide", { id: "panel" });
  else { run("layout.select", { stack: "panel-body", child: PANEL }); run("layout.show", { id: "panel" }); }
}

// Copies by props().view: none = the always-shown tab-bar toggle, which owns the runtime (heartbeat,
// bridge, commands) because a hidden block never starts; "panel" and "art" only display and edit.
export default class Q0Agents extends View {
  init(_props, cx) {
    this.selected = 1;
    this.view = props()?.view;
    this.styleName = props()?.style;
    this.style = STYLES[this.styleName] ?? null;
    this.overlay = props()?.overlay; // Set when the panel shows as a dialog.
    if (this.view) return;
    if (shared(DIALOG)) setShared(DIALOG, null); // Dialogs don't survive a restart or layout switch.
    this.enabled = shared("q0-agents.enabled") !== false;
    this.bridge = "Bridge not running";
    this.error = "";
    this.busy = false;
    this.launchBusy = false;
    this.nextLaunch = 0;
    this.lifecycleError = "";
    this.cached = null;
    this.directory = `${appHome()}/mods/q0-agents`;
    // Only transport heartbeat is periodic. agents()/terminals() are read reactively in render.
    cx.timer.every(750, cx => this.exchange(cx));
    cx.spawn(async cx => {
      for (;;) {
        const command = await nextCommand();
        const mode = /^mode-(\d+)-([01])$/.exec(command);
        if (mode && assignments(shared(STORE)).revision === Number(mode[1]))
          this.setMode(mode[2] === "1", cx);
        if (command.startsWith("select-")) {
          const match = /^select-(\d+)-([1-9])$/.exec(command);
          const saved = assignments(shared(STORE));
          if (match && saved.revision === Number(match[1])) {
            const s = this.cached?.slots[Number(match[2]) - 1];
            if (shared("q0-agents.enabled") !== false && s?.address && s.state !== "unavailable") run("agent.focus", { terminal: s.address });
          }
        }
        const a = /^assign-([1-9])$/.exec(command);
        if (a) this.assignCurrent(Number(a[1]), cx);
        const clear = /^clear-([1-9])$/.exec(command);
        if (clear) this.save(Number(clear[1]), null, cx);
        if (command === "toggle") togglePanel(this.styleName); // keys.json: "q0-agents.toggle"
        cx.notify();
      }
    });
  }

  // The dialog copy forgets itself however it closes (Esc, a click beside it, Ctrl-Q).
  async close() {
    if (this.overlay && shared(DIALOG) === this.overlay) setShared(DIALOG, null);
  }

  exchange(cx) {
    if (this.busy || !this.cached) return;
    this.busy = true;
    const body = { ...this.cached, timestamp: Date.now() };
    cx.spawn(async cx => {
      try {
        // Hidden runtime files are ignored by Herdr's mod source watcher.
        const path = `${this.directory}/.state.json`;
        const expected = await readTextFile(path);
        await writeTextFile(path, JSON.stringify(body), expected);
        this.manageBridge(cx);
        let label = "Bridge not running";
        try {
          const b = JSON.parse(await readTextFile(`${this.directory}/.bridge-status.json`));
          if (b && Date.now() - b.timestamp < 4000) label = b.message;
        } catch (_) { /* Bridge may not be installed or started yet. */ }
        if (this.bridge !== label || this.error) { this.bridge = label; this.error = ""; this.publish(); }
      } catch (e) {
        const message = `Cannot update keyboard: ${String(e)}`;
        if (this.error !== message) { this.error = message; this.publish(); }
      } finally { this.busy = false; }
    });
  }

  // Shared so the panel copy can show it; written only on change (every mod re-renders).
  publish() {
    const text = this.error || this.lifecycleError || this.bridge, error = Boolean(this.error);
    const s = shared(STATUS);
    if (s?.text !== text || s?.error !== error) setShared(STATUS, { text, error });
  }

  manageBridge(cx) {
    if (this.launchBusy || Date.now() < this.nextLaunch) return;
    this.nextLaunch = Date.now() + 5000;
    this.launchBusy = true;
    cx.spawn(async cx => {
      try {
        const config = JSON.parse(await readTextFile(`${this.directory}/.bridge-config.json`));
        if (!config) throw new Error("Re-run install_mod.py to configure the bridge");
        const result = await exec(config.python, [config.launcher, "ensure", "--directory", this.directory], { timeout: 3000 });
        if (result.code !== 0) throw new Error(result.stderr || "Bridge launcher failed");
        this.lifecycleError = result.stdout.trim() === "paused" ? "Bridge paused for maintenance" : "";
      } catch (e) { this.lifecycleError = `Cannot supervise bridge: ${String(e)}`; }
      finally { this.launchBusy = false; this.publish(); }
    });
  }

  save(slot, agent, cx) {
    setShared(STORE, assign(assignments(shared(STORE)), slot, agent));
    cx.notify();
  }

  setMode(enabled, cx) {
    setShared("q0-agents.enabled", enabled);
    setShared(STORE, nextRevision(assignments(shared(STORE))));
    cx.notify();
  }

  assignCurrent(slot, cx) {
    const f = focused();
    const agent = this.all?.find(a => a.address === (f?.terminal || f?.agent));
    if (agent) this.save(slot, agent, cx);
    else notify({ title: "Select an agent first", body: "Focus an agent in Herdr, then assign it to a number.", level: "info" });
  }

  // Seasonal links read as Advent of Code's: [bracketed] text in the style's link color, brighter on hover.
  button(id, text, action, t, bracket = true) {
    const el = div().id(id).px(9).py(6).rounded(5).text_size(12).cursor_pointer().on_click(action);
    return this.style
      ? el.text_color(t[this.style.link]).hover(s => s.text_color(t[this.style.hover])).child(bracket ? `[${text}]` : text)
      : el.text_color(t.foreground).hover(s => s.bg(t.hover)).child(text);
  }

  stateColor(state, t) {
    return state === "error" ? t.ansi1 : state === "unavailable" ? t.dim : t[state] || t.muted;
  }

  // Reconciliation is idempotent, so both copies may run it; only the toggle exports the snapshot.
  refresh() {
    const terminalList = terminals();
    const machineList = machines();
    this.all = candidates(agents(), terminalList, machineList);
    const previous = assignments(shared(STORE));
    const saved = reconcile(previous, this.all, terminalList, machineList);
    if (saved !== previous) setShared(STORE, saved);
    this.enabled = shared("q0-agents.enabled") !== false;
    this.cached = snapshot(saved, this.all, this.enabled);
    return saved;
  }

  render(cx) {
    const saved = this.refresh();
    const t = theme();
    return this.view === "panel" ? this.renderPanel(saved, t) : this.view === "art" ? this.renderArt(t) : this.renderToggle(t);
  }

  renderToggle(t) {
    const floating = Boolean(placement());
    const on = panelOpen() || Boolean(shared(DIALOG));
    const status = shared(STATUS);
    const stars = this.cached.slots.filter(s => s.state === "done").length;
    const tint = status?.error ? t.ansi1 : this.style ? t[this.style.link] : on ? t.foreground : t.muted;
    const button = h_flex().id("q0-toggle").h(26).px(8).gap(4).flex_none().items_center().rounded(6).text_size(12)
      .bg(on ? t.selected : t.chrome).text_color(tint)
      .hover(s => s.bg(t.hover)).tooltip(status?.text || "Q0 agents")
      // In the tab bar a press would drag the window; a floating button needs it to be dragged.
      .when(!floating, el => el.on_mouse_down("left", (_e, cx) => cx.stop_propagation()))
      .on_click(() => togglePanel(this.styleName)).child(this.style ? "[Q0]" : "Q0")
      // Unread finished agents are the stars still to collect.
      .when(Boolean(this.style) && stars > 0, el => el.child(div().text_color(t.done).child(`${stars}*`)));
    return floating ? button
      : h_flex().size_full().pr(10).items_center().justify_end().bg(t.chrome).border_b(1).border_color(t.border).child(button);
  }

  // Ornaments mirror the keypad lights; a lit one focuses its agent when clicked.
  ornament(slot, t) {
    const s = this.cached.slots[slot - 1];
    const live = Boolean(s.address) && s.state !== "unavailable";
    const tint = !s.address ? t.border : !this.enabled ? t.dim : s.state === "unavailable" ? t.ansi5 : this.stateColor(s.state, t);
    return div().id(`ornament-${slot}`).text_color(tint)
      .tooltip(s.address ? `Key ${slot} · ${s.label} · ${LABEL[s.state]}` : `Key ${slot} · Unassigned`)
      .when(s.state === "unavailable", el => el.opacity(0.5))
      .when(this.enabled && s.state === "working", el => el.loop("opacity", { from: 0.35, to: 1, period: 1400 }))
      .when(this.enabled && s.state === "blocked", el => el.loop("opacity", { from: 0.3, to: 1, period: 800 }))
      .when(live, el => el.cursor_pointer().hover(st => st.bg(t.hover)).on_click(() => run("agent.focus", { terminal: s.address })))
      .child(this.style.glyphs[slot - 1]);
  }

  renderArt(t) {
    const sidebar = find(layout(), "sidebar")?.size?.px ?? Infinity;
    const base = v_flex().size_full().bg(t.chrome).items_center().justify_center().text_size(12).line_height("15px").font_family("JetBrains Mono");
    // The collapsed rail has no room for the art: hang the keys as a string of lights under a star.
    if (sidebar < 160) return base.text_size(11).child(div().text_color(t.done).child("*"))
      .children([1,2,3,4,5,6,7,8,9].map(slot => this.ornament(slot, t)));
    const cell = (ch, row, col) => {
      const p = this.style.paint(ch, row, col, t);
      const el = div().whitespace_nowrap().text_color(p.color).child(ch);
      return p.loop ? el.loop("opacity", p.loop) : p.opacity ? el.opacity(p.opacity) : el;
    };
    return base.children(this.style.art.map((line, row) => h_flex().children([...line].map((ch, col) =>
      /[1-9]/.test(ch) ? this.ornament(Number(ch), t) : cell(ch, row, col)))));
  }

  renderPanel(saved, t) {
    const keyByAddress = new Map(saved.slots.flatMap((s, i) => s ? [[s.address, i + 1]] : []));
    const waiting = this.all.filter(a => !keyByAddress.has(a.address) && a.state !== "unavailable");
    const status = shared(STATUS);
    const color = s => this.stateColor(s, t);
    const row = slot => {
      const s = this.cached.slots[slot - 1];
      return h_flex().gap(8).items_center().children([
        div().id(`slot-${slot}`).w(34).h(34).flex_none().rounded(5).flex().items_center().justify_center()
          .bg(this.selected === slot ? t.selected : t.raised).text_color(color(s.state))
          .cursor_pointer().tooltip(`Choose slot ${slot}`).on_click((_e, cx) => { this.selected = slot; cx.notify(); }).child(String(slot)),
        v_flex().flex_1().min_w(0).gap(2).children([
          div().truncate().text_size(12).text_color(t.foreground).child(s.label),
          div().text_size(11).text_color(color(s.state)).child(LABEL[s.state]),
        ]),
        ...(this.style && s.state === "done" ? [div().text_size(12).text_color(t.done).child("**")] : []),
        ...(s.address && s.state !== "unavailable"
          ? [this.button(`show-${slot}`, "Show", () => run("agent.focus", { terminal: s.address }), t)] : []),
      ]);
    };
    return v_flex().size_full().min_h(0).bg(t.chrome).p(14).gap(12).text_size(13).children([
      h_flex().items_center().justify_between().children([
        this.style
          ? h_flex().gap(8).items_center().children([
            div().font_semibold().text_color(t[this.style.heading]).child("Herdr Q0"),
            div().text_size(11).text_color(t[this.style.sub]).child(this.style.subtitle())])
          : div().font_semibold().child("Q0 agents"),
        this.button("mode", this.enabled ? "Agent mode" : "Number mode", (_e, cx) => {
          this.setMode(shared("q0-agents.enabled") === false, cx);
        }, t),
      ]),
      div().text_size(11).text_color(status?.error ? t.ansi1 : t.muted).child(status?.text || "Bridge not running"),
      v_flex().id("slots").gap(6).children([1,2,3,4,5,6,7,8,9].map(row)),
      h_flex().gap(4).children([
        this.button("assign-current", `Assign current → ${this.selected}`, (_e, cx) => this.assignCurrent(this.selected, cx), t),
        ...(waiting.length ? [this.button("next-waiting", "Next waiting", (_e, cx) => this.save(this.selected, waiting[0], cx), t)] : []),
      ]),
      div().text_size(11).text_color(t.muted).child(waiting.length
        ? `${waiting.length} waiting. Choose an agent below to replace key ${this.selected}.`
        : "New agents fill empty keys automatically. Existing agents keep their numbers."),
      v_flex().id("choices").flex_1().min_h(0).overflow_y_scrollbar().gap(3).children(
        this.all.length ? this.all.map(a => this.button(`candidate-${a.address}`, `${keyByAddress.has(a.address) ? `Key ${keyByAddress.get(a.address)}` : "Waiting"} · ${a.label} · ${a.address}`, (_e, cx) => this.save(this.selected, a, cx), t, false))
          : [div().text_color(t.muted).child("Agents appear here when they report status.")]),
      div().text_size(11).text_color(t.dim).child("M1 toggles numbers · Hold M5 for number entry"),
    ]);
  }
}
