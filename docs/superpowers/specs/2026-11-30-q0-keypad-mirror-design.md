# Q0 keypad mirror and keypad actions

## Intent

The Q0 panel is opened rarely and its reassignment tools are never used. Repurpose it as the on-screen half of the keypad: what each key is doing, for how long, and what every control does right now. Add two keypad actions the user wants daily — jump to whoever needs them, and go back — plus knob navigation.

## Decisions (user)

- Panel = **keypad mirror**: the Q0 Plus number keys in numpad order (7 8 9 / 4 5 6 / 1 2 3), each lit in its live state color with its agent. Click jumps; right-click offers "Replace…". The candidate list, Assign current and Next waiting go away.
- Add to the mirror: **time in state** per key; a **detail strip** for one key (title, branch, folder, age, Show, Peek); a **live key legend**; a **Dock badge** with the count of agents that need you or finished unread.
- Hardware (firmware flash authorized): **M4 = jump to whoever needs you** (Needs you first, then oldest unread finished); M4's LED is amber when there is someone, dark otherwise. **Knob in agent mode**: turn moves a highlight across assigned keys 1–9; press jumps to the highlight; press with no live highlight goes **back** to the previously focused agent. Number mode keeps volume/mute.
- M2 and M3 stay the user's VIA/Raycast keys. Numpad keys other than 1–9 keep typing.
- Not doing: sub-agent counts, connection strip, M3 panel key, LED test, numpad action keys.

## Approaches considered

1. **Firmware owns the knob cursor** (chosen): turns move a cursor over non-off, available slots locally with instant LED feedback; the pad tells the host the cursor slot for the panel highlight and sends a normal selection (op 3) on press. Back is a new event. Low latency, no new host round trip per detent.
2. Host owns the cursor: every detent goes to Herdr and back. Laggy LED feedback and more moving parts.
3. VIA custom keys only, user places them: flexible but leaves the default pad without the feature. M4 gets a VIA custom keycode anyway, so the user can move it later.

## Design

### Panel (mod/main.js, mod/model.js)

- Grid of 9 key cells, fixed numpad order. Cell: number, agent label (truncated), `State age` (e.g. `Working 41m`, `Unread 2m`, `Needs you`, `Idle 6h`). Age = now − when the runtime copy observed the agent enter its current state (shared `q0-agents.changed`, as Herdr's own Agents list does; tab `changed_at`/`working_since` describe a whole tab, not each agent). Minutes below an hour, hours below a day, then days; `<1m` under a minute.
- Click a live key (address, not unavailable) → `agent.focus`. Empty/unavailable keys have no click handler. Right-click any key → popup "Replace key N" listing candidates (same `assign()` semantics as today) — preserves the overflow path DESIGN.md requires.
- Detail strip shows, in priority: hovered key, else knob-highlighted key, else the M4 target. Fields: title, program, space/tab, branch, cwd, age; actions `Show` and `Peek` (`terminal.peek`), only for live keys.
- Legend lines reflect current mode and firmware features: M1 (next mode), M4 (target label or "nothing waiting"), Knob (turn/press meaning, back target), hold M5, other keys type. M4/Knob lines appear only when the bridge reports the actions feature.
- Panel copy refreshes ages with one 30 s timer that no-ops while `window()?.visible` is false. It still never runs the heartbeat or command loop.
- Runtime copy: `setBadge` with the count of candidates in `blocked` or `done`, only when the count changes (`null` at 0). Tracks focus history (current, previous agent address) from `focused()` for back.
- Seasonal styles keep working: mirror cells use the style's link/heading tokens like the rest of the panel.

### Commands (bridge → mod `nextCommand`)

The bridge runs `herdr-app do q0-agents.<command>`; Herdr routes only `<mod>.<command>` to a mod, and the mod receives `<command>`.

- `attention-REV`: focus the attention target if REV matches the shared revision.
- `back-REV`: focus the previous agent if REV matches and it is still a live candidate.
- `cursor-REV-N` (N 0–9): sets shared `q0-agents.cursor` = `{slot: N, at: ms}`; 0 clears. Display only.
- Attention target = live candidates with state `blocked` (oldest observed first), then `done` (oldest first). Like the key LEDs it follows Herdr's state: it clears when the agent stops needing you (you answer it, or a finished agent is seen), not merely when you visit. Snapshot gains `attention: bool`.

### Protocol and firmware

- State (op 2) adds byte 19 = attention flag (0/1); `hq_valid_state` rejects >1. Older bridges send 0.
- Handshake response adds byte 13 = feature bits; bit 0 = actions (attention/back/cursor). Bridge publishes `features` in `.bridge-status.json`; the mod shares it.
- New custom keycode `HQ_ATTENTION = QK_KB_1`, default on M4 (BASE). In agent mode with attention set → event op 6, swallow press/release. Otherwise swallowed with no event (LED dark says why).
- M4 LED (index 18): amber steady when active and attention, else dark.
- Encoder events (`IS_ENCODEREVENT`) in agent mode: move cursor over slots whose state is not off/unavailable, wrapping in numeric order; send op 8 with slot; swallow (no volume). Cursor expires after 4000 ms (send op 8 slot 0 on expiry is not required; the host expires by time too).
- Knob press keycode `KC_AUDIO_MUTE` in agent mode: live cursor → op 3 with cursor slot (existing selection path) and clear; else op 7 (back). Swallow press/release pairs as today.
- Cursor LED: highlighted key alternates its state color and white at ~4 Hz.
- Build with `SKIP_VERSION=yes` so the VIA EEPROM magic stops changing per build date. Bump `VIA_FIRMWARE_VERSION` to `0x51304803`. Add `Q0: Needs me` custom keycode to the VIA definition.

### Flash

Back up VIA (`via_config.py --backup`), flash, restore the backup with M4 set to `0x7E01` (the reset is expected once because the old build's magic differs), verify read-back, resume the bridge, then physical checks.

## Constraints

- Keys stay spatially fixed; no no-op actions in the panel.
- Never infer agent state from terminal text; Peek is user-initiated display.
- Controller never sends input to agents.
- Firmware: keep VIA command handling, four dynamic layers, paired swallowed releases, final-frame LED pass.

## Left to the builder

Exact cell sizes and spacing within the existing DESIGN.md scale; legend wording; replace-popup size.
