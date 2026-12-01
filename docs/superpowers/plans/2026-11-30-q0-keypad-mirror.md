# Q0 Keypad Mirror and Keypad Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Q0 panel's reassignment UI with a live keypad mirror, and add M4 "jump to whoever needs you", knob highlight/jump, and knob-press "back" across firmware, bridge and mod.

**Architecture:** The mod derives everything from existing Herdr data (agents, tabs, panes) and exposes three new revision-checked commands. The bridge forwards three new device events to those commands and adds an attention byte to the state packet. The firmware owns the knob cursor and M4 LED locally.

**Tech Stack:** Herdr gpui-kit JS mod, Python bridge (hidapi), QMK C firmware (pinned `d194c07…`), Node test runner, unittest, C host harness.

**Spec:** `docs/superpowers/specs/2026-11-30-q0-keypad-mirror-design.md`

## Global Constraints

- Keys stay in fixed numpad order 7 8 9 / 4 5 6 / 1 2 3; no panel action that cannot succeed.
- Commands carrying a revision are ignored unless it equals `assignments(shared(STORE)).revision`.
- State codes unchanged: off 0, idle 1, working 2, done 3, blocked 4, error 5, unavailable 6.
- New wire values: state byte 19 = attention (0/1); handshake byte 13 bit 0 = actions; device events op 6 attention, op 7 back, op 8 cursor (slot at byte 9, 0 = none).
- `HQ_ATTENTION = QK_KB_1` (`0x7E01`), default on M4; M4 LED index 18; cursor timeout 4000 ms.
- `VIA_FIRMWARE_VERSION 0x51304803`; build with `SKIP_VERSION=yes`.
- Panel copy: one 30 s timer, no command loop. Runtime copy owns heartbeat, commands, badge, focus history.

## Review Focus

- No one needs you: M4 LED dark, `attention-REV` focuses nothing, legend says "nothing waiting".
- Back with no previous agent, or the previous agent has closed: nothing is focused.
- Knob turned when every slot is off/unavailable: cursor stays 0; press goes back.
- Knob in number mode, or with Fn held: volume/mute unchanged (events pass through).
- Stale revision on `attention-`/`back-`/`cursor-` commands: ignored.

---

### Task 1: Model helpers (mod/model.js)

**Files:** Modify `mod/model.js`; Test `tests/model.test.js`

**Interfaces — Produces:**
- `formatAge(ms: number | null): string` → `""` for null, `"<1m"`, `"41m"`, `"6h"`, `"3d"`.
- `stateSince(agent, tabs): number | null` — `working_since` for working agents, else `changed_at`, from the tab whose id is `agent.tab`.
- `attentionTarget(all, tabs): candidate | null` — live (`state !== "unavailable"`) blocked by oldest `stateSince`, then done.
- `snapshot(...)` result gains `attention: boolean` (= target exists).
- `candidates()` entries gain `tab`, `space`, `title` (pass-through from `agents()`).

- [ ] Tests: `formatAge(null)===""`, `formatAge(30e3)==="<1m"`, `formatAge(41*60e3)==="41m"`, `formatAge(6*3600e3)==="6h"`, `formatAge(3*86400e3)==="3d"`; target prefers blocked over an older done; among two done picks older; unavailable blocked is skipped; snapshot `attention` true/false accordingly.
- [ ] Run `node --experimental-vm-modules --test tests/model.test.js` → fail; implement; pass.

### Task 2: Runtime commands, badge, focus history (mod/main.js)

**Interfaces — Consumes:** Task 1. **Produces:** commands `attention-REV`, `back-REV`, `cursor-REV-N`; shared `q0-agents.cursor` `{slot, at}`; `setBadge`.

- [ ] Tests in `tests/mod.test.js`: badge set to `"1"` when one agent done, `null` at 0, not re-set when unchanged; `attention-REV` focuses blocked agent, stale REV ignored, no target → no call; focus history: focus t1 then t2, `back-REV` focuses t1; previous gone → no call; `cursor-REV-3` sets shared cursor slot 3.
- [ ] Implement in the runtime copy (badge in `refresh()` path only for the runtime copy; history from `focused()` in `refresh()`).

### Task 3: Keypad mirror panel (mod/main.js)

**Interfaces — Consumes:** Tasks 1–2. **Produces:** panel view ids `key-1`…`key-9`, `detail`, `legend`, popup view `replace` with ids `replace-<address>`.

- [ ] Tests: panel renders ids `key-7,key-8,key-9,key-4,…,key-3` in that order; click handler present only for live keys and runs `agent.focus`; right-click on a key calls `openOverlay` with `{view:"replace", slot}`; replace view click assigns and closes overlay; old ids `assign-current`, `next-waiting`, `candidate-*` gone; panel copy registers exactly one timer and no spawn.
- [ ] Implement grid, detail strip (hover > cursor > attention target), legend (M4/Knob lines only when shared bridge features include actions), 30 s visible-only refresh.

### Task 4: Bridge protocol (bridge.py)

**Interfaces — Consumes:** snapshot `attention`. **Produces:** status `features: ["actions"]` when handshake byte 13 bit 0 set.

- [ ] Tests in `tests/test_bridge.py`: `state_packet` byte 19 = 1 when `attention` true, 0 when absent; `device_command(op6, rev)` → `attention-REV`; op 7 → `back-REV`; op 8 slot 4 → `cursor-REV-4`; op 3 unchanged; `handshake` returns features from byte 13; op 6/7 trigger app activation, op 8 does not.
- [ ] Implement (rename `selection_command` → `device_command`, update callers/tests).

### Task 5: Firmware (firmware/keymap.c, protocol.h, config.h, via-definition.json, build.py)

- [ ] Harness tests in `tests/firmware_test.c`: state byte 19 >1 rejected; handshake reply byte 13 = 1; M4 press with attention → op 6, release swallowed; without attention → no event, swallowed; LED 18 amber only with attention in agent mode; encoder CW in agent mode moves cursor skipping off/unavailable and sends op 8, no volume; encoder in number mode passes through; knob press with live cursor → op 3 slot; after 4000 ms → op 7; mute press in number mode passes through.
- [ ] Implement; add `"Q0: Needs me"` custom keycode; M4 default `HQ_ATTENTION`; bump version; `build.py` passes `SKIP_VERSION=yes`.
- [ ] Run harness (`cc … tests/firmware_test.c`), then pinned ARM build via `build.py`, refresh BIN/ELF/manifest.

### Task 6: Docs and deploy

- [ ] README controls/lights tables (M4, knob), panel description; DESIGN.md panel section → mirror; hardware.md protocol bytes/ops/feature bit/SKIP_VERSION.
- [ ] `install_mod.py`, native check, screenshot of panel (side panel and seasonal style).

### Task 7: Flash and physical verification (needs the user)

- [ ] Pause bridge; `via_config.py --backup backups/before-actions-flash.json`; build restore file with layer 0 row 4 col 0 = `0x7E01`.
- [ ] User: unplug, hold circle key, reconnect. Verify `dfu-util -l` single Q0 Plus bootloader; flash alt 0 @ `0x08000000`.
- [ ] Restore VIA file, read back; resume bridge; verify handshake features, then user checks: M2/M3 Raycast intact, M4 amber/dark + jump, knob highlight/jump/back, volume in number mode, M1, M5.
