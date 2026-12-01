import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

// Shared harness: evaluates the real mod/model.js and mod/main.js sources in a sandboxed VM against
// a mocked "herdr" host, so tests exercise the actual shipped code rather than a reimplementation.
async function harness() {
  let now = Date.now(), launchResult = { code: 0, stdout: "running", stderr: "" };
  const context = vm.createContext({ console, Date: { now: () => now } });
  const saved = new Map(), files = new Map(), calls = [], errors = [], ids = [], launches = [], badges = [];
  files.set("/herdr/mods/q0-agents/.bridge-config.json", JSON.stringify({ python: "/repo/.venv/bin/python", launcher: "/repo/bridge_lifecycle.py" }));
  let deliver;
  const nativeAgents = [{ address: 'kenya/t1', status: 'done', space_name: 'API', title: 'Fix', tab: 'tab1', space: 'space1', program: { name: 'Claude Code' } }];
  const nativeTerminals = [{ address: 'kenya/t1', state: 'live', status: 'done' }];
  const nativeMachines = [{ name: 'kenya', layout: 'ready' }];
  const nativeSpaces = [{ id: 'space1', name: 'API Space', branch: 'main', folder: '/repo/api', tabs: [{ id: 'tab1', changed_at: 1000, working_since: null }] }];
  const nativePanes = [{ terminal: 'kenya/t1', cwd: '/repo/api' }];
  let windowVisible = true, focusAddr = 'kenya/t1';
  const clicks = new Map(), hovers = new Map(), rightClicks = new Map();
  function node() {
    let proxy, own;
    proxy = new Proxy({}, { get(_target, name) {
      if (name === 'when') return (condition, fn) => condition ? fn(proxy) : proxy;
      if (name === 'id') return id => { ids.push(id); own = id; return proxy };
      if (name === 'on_click') return fn => { if (own) clicks.set(own, fn); return proxy };
      if (name === 'on_hover') return fn => { if (own) hovers.set(own, fn); return proxy };
      if (name === 'on_mouse_down') return (button, fn) => { if (own && button === 'right') rightClicks.set(own, fn); return proxy };
      return () => proxy;
    } }); return proxy;
  }
  const host = { agents: () => nativeAgents, terminals: () => nativeTerminals, machines: () => nativeMachines,
    spaces: () => nativeSpaces, panes: () => nativePanes,
    focused: () => focusAddr ? { terminal: focusAddr } : null, theme: () => ({}), shared: k => saved.get(k), setShared: (k, v) => saved.set(k, v),
    exec: async (...args) => { assert.ok(files.has("/herdr/mods/q0-agents/.state.json")); launches.push(args); return launchResult },
    appHome: () => '/herdr', nextCommand: () => new Promise(resolve => { deliver = resolve }), run: (...args) => calls.push(args), notify: () => {},
    openOverlay: spec => { calls.push(['openOverlay', spec]); return 'ov1' }, closeOverlay: id => calls.push(['closeOverlay', id]), placement: () => null,
    setBadge: text => badges.push(text), window: () => ({ visible: windowVisible }),
    readTextFile: async p => files.get(p) ?? null, writeTextFile: async (p, text, expected) => {
      assert.equal(files.get(p) ?? null, expected); files.set(p, text);
    } };
  let currentProps = {}, hidden = true, board = false; host.props = () => currentProps;
  host.layout = () => board ? { id: 'root', children: [] }
    : { id: 'root', children: [{ id: 'panel', hidden, children: [{ id: 'panel-body', active: 'q0-agents', children: [{ id: 'q0-agents' }] }] }] };
  const synthetic = (exports) => new vm.SyntheticModule(Object.keys(exports), function () { for (const [k, v] of Object.entries(exports)) this.setExport(k, v) }, { context });
  const model = new vm.SourceTextModule(await readFile(new URL('../mod/model.js', import.meta.url), 'utf8'), { context });
  await model.link(() => { }); await model.evaluate();
  const main = new vm.SourceTextModule(await readFile(new URL('../mod/main.js', import.meta.url), 'utf8'), { context });
  await main.link(name => name === 'herdr' ? synthetic(host) : name === './model.js' ? model :
    name === 'gpui-kit' ? synthetic({ View: class { }, div: node }) : synthetic({ v_flex: node, h_flex: node }));
  await main.evaluate();
  const flush = () => new Promise(resolve => setImmediate(resolve));
  return {
    main, host, saved, files, calls, errors, ids, launches, badges, clicks, hovers, rightClicks, node,
    nativeAgents, nativeTerminals, nativeMachines, nativeSpaces, nativePanes,
    get now() { return now }, set now(v) { now = v }, get launchResult() { return launchResult }, set launchResult(v) { launchResult = v },
    get currentProps() { return currentProps }, set currentProps(v) { currentProps = v },
    get hidden() { return hidden }, set hidden(v) { hidden = v }, get board() { return board }, set board(v) { board = v },
    deliver: (...a) => deliver(...a), flush,
    windowVisible: v => { windowVisible = v }, setFocused: addr => { focusAddr = addr },
  };
}

test('real mod lifecycle: reactive status → atomic snapshot; commands reject stale mappings', async () => {
  const h = await harness();
  const { main, host, saved, files, calls, errors, ids, launches, clicks } = h;
  let tick;
  const cx = { timer: { every(_ms, fn) { tick = fn } }, spawn(fn) { fn(cx).catch(e => errors.push(e)) }, notify() { }, stop_propagation() { } };
  const mod = new main.namespace.default(); mod.init({}, cx); mod.render(cx);
  // The panel copy only views, refreshing on one visible-only timer: no command loop or second heartbeat.
  let panelTimerCalls = 0, panelSpawnCalls = 0; h.currentProps = { view: 'panel' };
  const view = new main.namespace.default();
  view.init({ view: 'panel' }, { ...cx, timer: { every() { panelTimerCalls++ } }, spawn() { panelSpawnCalls++ } });
  h.currentProps = {}; assert.equal(panelTimerCalls, 1); assert.equal(panelSpawnCalls, 0);
  const flush = h.flush;
  tick(cx); await flush();
  let s = JSON.parse(files.get('/herdr/mods/q0-agents/.state.json'));
  assert.equal(s.slots[0].address, 'kenya/t1'); assert.equal(s.slots[0].state, 'done');
  assert.equal(launches.length, 1);
  assert.equal(launches[0][0], "/repo/.venv/bin/python");
  assert.deepEqual(Array.from(launches[0][1]), ["/repo/bridge_lifecycle.py", "ensure", "--directory", "/herdr/mods/q0-agents"]);
  const revision = s.revision;
  mod.render(cx); tick(cx); await flush();
  assert.equal(JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')).revision, revision);
  assert.ok(ids.includes('q0-toggle')); assert.ok(!ids.includes('key-1'));
  ids.length = 0; view.render(cx);
  assert.ok(ids.includes('key-1')); assert.ok(!ids.includes('q0-toggle'));
  assert.ok(!ids.includes('assign-current')); assert.ok(!ids.includes('next-waiting'));
  assert.ok(!ids.some(id => id.startsWith('candidate-')));
  h.clicks.clear(); ids.length = 0; h.nativeMachines[0].layout = 'unavailable'; view.render(cx);
  assert.ok(ids.includes('key-1')); // the cell stays; only its click handler goes away
  assert.ok(!h.clicks.has('key-1'));
  h.nativeMachines[0].layout = 'ready'; ids.length = 0; view.render(cx);
  assert.ok(h.clicks.has('key-1'));
  h.clicks.get('key-1')(); assert.equal(JSON.stringify(calls), JSON.stringify([['agent.focus', { terminal: 'kenya/t1' }]]));
  calls.length = 0; view.render(cx);
  // ctrl-q → q0-agents.toggle opens our stack child, then closes the panel.
  h.deliver('toggle'); await flush();
  assert.deepEqual(calls.map(c => c[0]), ['layout.select', 'layout.show']); assert.equal(calls[0][1].child, 'q0-agents');
  h.hidden = false; calls.length = 0; h.deliver('toggle'); await flush();
  assert.equal(JSON.stringify(calls), JSON.stringify([['layout.hide', { id: 'panel' }]])); calls.length = 0;
  // A layout without the side panel (Board) shows the panel as a dialog; Ctrl-Q closes it again.
  h.board = true; h.deliver('toggle'); await flush();
  assert.equal(calls[0][0], 'openOverlay'); assert.equal(calls[0][1].kind, 'dialog'); assert.equal(calls[0][1].props.view, 'panel');
  assert.equal(saved.get('q0-agents.dialog'), 'ov1'); calls.length = 0; h.deliver('toggle'); await flush();
  assert.equal(JSON.stringify(calls), JSON.stringify([['closeOverlay', 'ov1']])); assert.equal(saved.get('q0-agents.dialog'), null);
  // Closed by Esc or a click beside it: the dialog copy forgets itself, so the next Ctrl-Q reopens.
  calls.length = 0; h.deliver('toggle'); await flush(); h.currentProps = { view: 'panel', overlay: 'ov1' };
  const dialog = new main.namespace.default(); dialog.init({}, { ...cx, timer: { every() { } } }); h.currentProps = {}; await dialog.close();
  assert.equal(saved.get('q0-agents.dialog'), null); calls.length = 0; h.deliver('toggle'); await flush();
  assert.equal(calls[0][0], 'openOverlay'); h.board = false; calls.length = 0; saved.set('q0-agents.dialog', null);
  h.deliver(`select-${revision - 1}-1`); await flush(); assert.equal(calls.length, 0);
  h.deliver(`select-${revision}-1`); await flush(); assert.equal(calls[0][0], 'agent.focus');
  h.nativeAgents[0].status = 'idle'; mod.render(cx); tick(cx); await flush();
  s = JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')); assert.equal(s.slots[0].state, 'idle');
  h.deliver(`mode-${revision}-0`); await flush();
  // Reject before a render can refresh the instance's old cached enabled flag.
  h.deliver(`select-${revision + 1}-1`); await flush(); assert.equal(calls.length, 1);
  mod.render(cx); tick(cx); await flush();
  s = JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')); assert.equal(s.enabled, false);
  assert.equal(s.revision, revision + 1);
  h.deliver(`select-${revision}-1`); await flush(); assert.equal(calls.length, 1);
  h.deliver('clear-1'); await flush(); mod.render(cx); tick(cx); await flush();
  s = JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')); assert.equal(s.slots[0].address, 'kenya/t1');
  // A new agent is assigned on its first native data update, with no user command.
  h.nativeAgents.push({ address: 'kenya/t2', status: 'working', title: 'New' });
  h.nativeTerminals.push({ address: 'kenya/t2', state: 'live', status: 'working' });
  mod.render(cx); tick(cx); await flush();
  s = JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')); assert.equal(s.slots[1].address, 'kenya/t2');
  h.nativeAgents.splice(1, 1); h.nativeTerminals.splice(1, 1);
  mod.render(cx); tick(cx); await flush();
  s = JSON.parse(files.get('/herdr/mods/q0-agents/.state.json')); assert.equal(s.slots[1].address, null);
  assert.ok([...files.keys()].every(p => p.split('/').at(-1).startsWith('.')));
  assert.equal(launches.length, 1); // Heartbeat ticks do not spawn a launcher each time.
  h.now += 5001; h.launchResult = { code: 1, stdout: "", stderr: "launcher unavailable" };
  tick(cx); await flush();
  assert.match(mod.lifecycleError, /launcher unavailable/);
  h.now += 5001; h.launchResult = { code: 0, stdout: "paused", stderr: "" };
  tick(cx); await flush(); assert.match(mod.lifecycleError, /paused/);
  assert.match(saved.get('q0-agents.status').text, /paused/); // Shared for the panel copy.
  h.now += 5001; h.launchResult = { code: 0, stdout: "started", stderr: "" };
  tick(cx); await flush(); assert.equal(mod.lifecycleError, "");
  assert.equal(launches.length, 4); // A failed/exited bridge is retried; no overlapping launcher.
  assert.deepEqual(errors, []);
});

test('seasonal art: a view-only copy whose lit key star/ornament focuses its agent; dark/unavailable ones do nothing', async () => {
  const h = await harness();
  const { main, calls, ids, clicks } = h;
  let tick;
  const cx = { timer: { every(_ms, fn) { tick = fn } }, spawn(fn) { fn(cx).catch(() => { }) }, notify() { }, stop_propagation() { } };
  let treeTimers = 0; h.currentProps = { view: 'art', style: 'nativity' };
  const tree = new main.namespace.default();
  tree.init({}, { ...cx, timer: { every() { treeTimers++ } }, spawn() { treeTimers++ } });
  h.currentProps = {}; assert.equal(treeTimers, 0);
  h.nativeMachines[0].layout = 'unavailable';
  clicks.clear(); ids.length = 0; tree.render(cx);
  assert.ok(ids.includes('ornament-1')); assert.ok(ids.includes('ornament-9')); assert.ok(!clicks.has('ornament-1'));
  h.nativeMachines[0].layout = 'ready'; clicks.clear(); tree.render(cx);
  assert.ok(clicks.has('ornament-1')); assert.ok(!clicks.has('ornament-2'));
  clicks.get('ornament-1')(); assert.equal(JSON.stringify(calls), JSON.stringify([['agent.focus', { terminal: 'kenya/t1' }]]));
});

test('attention-REV focuses the attention target, ignoring a stale revision or no target', async () => {
  const h = await harness();
  const { main, saved, calls } = h;
  let tick;
  const cx = { timer: { every(_ms, fn) { tick = fn } }, spawn(fn) { fn(cx).catch(() => { }) }, notify() { }, stop_propagation() { } };
  const mod = new main.namespace.default(); mod.init({}, cx); mod.render(cx);
  const revision = JSON.parse(JSON.stringify(saved.get('q0-agents.assignments.v1'))).revision;
  h.nativeAgents[0].status = 'blocked'; mod.render(cx);
  h.deliver(`attention-${revision - 1}`); await h.flush();
  assert.equal(calls.length, 0);
  h.deliver(`attention-${revision}`); await h.flush();
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(['agent.focus', { terminal: 'kenya/t1' }]));
  calls.length = 0;
  h.nativeAgents[0].status = 'idle'; mod.render(cx);
  h.deliver(`attention-${revision}`); await h.flush();
  assert.equal(calls.length, 0); // Nobody needs you: no call.
});

test('back-REV focuses the previous agent; stale revision or a closed previous agent is ignored', async () => {
  const h = await harness();
  const { main, saved, calls } = h;
  let tick;
  const cx = { timer: { every(_ms, fn) { tick = fn } }, spawn(fn) { fn(cx).catch(() => { }) }, notify() { }, stop_propagation() { } };
  h.nativeAgents.push({ address: 'kenya/t2', status: 'idle', title: 'Second', tab: 'tab1', space: 'space1' });
  h.nativeTerminals.push({ address: 'kenya/t2', state: 'live', status: 'idle' });
  const mod = new main.namespace.default(); mod.init({}, cx); mod.render(cx);
  const revision = saved.get('q0-agents.assignments.v1').revision;
  h.setFocused('kenya/t2'); mod.render(cx); // t1 is now "previous"
  h.deliver(`back-${revision - 1}`); await h.flush();
  assert.equal(calls.length, 0);
  h.deliver(`back-${revision}`); await h.flush();
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(['agent.focus', { terminal: 'kenya/t1' }]));
  // The previous agent closes: back no longer has anywhere to go.
  calls.length = 0;
  h.nativeAgents.splice(0, 1); h.nativeTerminals.splice(0, 1);
  mod.render(cx);
  h.deliver(`back-${revision}`); await h.flush();
  assert.equal(calls.length, 0);
});

test('cursor-REV-N sets the shared knob highlight, ignoring a stale revision', async () => {
  const h = await harness();
  const { main, saved } = h;
  const cx = { timer: { every() { } }, spawn(fn) { fn(cx).catch(() => { }) }, notify() { }, stop_propagation() { } };
  const mod = new main.namespace.default(); mod.init({}, cx); mod.render(cx);
  const revision = saved.get('q0-agents.assignments.v1').revision;
  h.deliver(`cursor-${revision - 1}-3`); await h.flush();
  assert.equal(saved.get('q0-agents.cursor'), undefined);
  h.now = 123456;
  h.deliver(`cursor-${revision}-3`); await h.flush();
  assert.equal(JSON.stringify(saved.get('q0-agents.cursor')), JSON.stringify({ slot: 3, at: 123456 }));
  h.deliver(`cursor-${revision}-0`); await h.flush();
  assert.equal(saved.get('q0-agents.cursor'), null);
});

test('Dock badge reflects agents needing you or finished unread, only written when it changes', async () => {
  const h = await harness();
  const { main, badges } = h;
  const cx = { timer: { every() { } }, spawn(fn) { fn(cx).catch(() => { }) }, notify() { }, stop_propagation() { } };
  const mod = new main.namespace.default(); mod.init({}, cx);
  h.nativeAgents[0].status = 'done'; mod.render(cx);
  assert.equal(badges.at(-1), '1');
  const countAfterFirst = badges.length;
  mod.render(cx); // Unchanged: no new call.
  assert.equal(badges.length, countAfterFirst);
  h.nativeAgents[0].status = 'idle'; mod.render(cx);
  assert.equal(badges.at(-1), null);
});

test('panel: keys render in fixed numpad order with live-only click handlers; right-click opens Replace', async () => {
  const h = await harness();
  const { main, ids, calls, clicks, rightClicks } = h;
  const cx = { timer: { every() { } }, spawn() { }, notify() { }, stop_propagation() { } };
  h.currentProps = { view: 'panel' };
  const view = new main.namespace.default(); view.init({ view: 'panel' }, cx);
  h.currentProps = {};
  ids.length = 0; view.render(cx);
  assert.deepEqual(ids.filter(id => id.startsWith('key-')), ['key-7', 'key-8', 'key-9', 'key-4', 'key-5', 'key-6', 'key-1', 'key-2', 'key-3']);
  assert.ok(ids.includes('detail')); assert.ok(ids.includes('legend'));
  assert.ok(clicks.has('key-1')); // kenya/t1 is live
  assert.ok(!clicks.has('key-2')); // unassigned
  calls.length = 0;
  rightClicks.get('key-1')({}, cx);
  assert.equal(calls[0][0], 'openOverlay');
  assert.equal(JSON.stringify(calls[0][1]), JSON.stringify({ mod: 'q0-agents', kind: 'popup', width: 320, height: 360, props: { view: 'replace', slot: 1, style: undefined } }));
});

test('replace popup lists candidates and assigns the slot on click, then closes itself', async () => {
  const h = await harness();
  const { main, saved, calls, ids, clicks } = h;
  const cx = { timer: { every() { } }, spawn() { }, notify() { }, stop_propagation() { } };
  h.nativeAgents.push({ address: 'kenya/t2', status: 'idle', title: 'Second' });
  h.nativeTerminals.push({ address: 'kenya/t2', state: 'live', status: 'idle' });
  h.currentProps = { view: 'replace', slot: 1, overlay: 'ov1' };
  const replace = new main.namespace.default(); replace.init({}, cx);
  ids.length = 0; replace.render(cx);
  assert.ok(ids.some(id => id === 'replace-kenya/t2'));
  assert.ok(!ids.some(id => id.startsWith('candidate-')));
  calls.length = 0;
  clicks.get('replace-kenya/t2')({}, cx);
  h.currentProps = {};
  assert.equal(saved.get('q0-agents.assignments.v1').slots[0].address, 'kenya/t2');
  assert.ok(calls.some(c => c[0] === 'closeOverlay' && c[1] === 'ov1'));
});
