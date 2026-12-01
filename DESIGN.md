---
name: Herdr Q0 Agents
description: Native Herdr panel for nine stable Keychron Q0 Plus agent slots.
typography:
  body:
    fontSize: "13px"
  control:
    fontSize: "12px"
  meta:
    fontSize: "11px"
rounded:
  control: "5px"
spacing:
  panel: "14px"
  section: "12px"
  row: "6px"
  row-content: "8px"
  compact: "4px"
  candidate: "3px"
  label-stack: "2px"
components:
  action:
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "6px 9px"
  key-cell:
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: "68px"
---

# Design System: Herdr Q0 Agents

## Overview

Q0 Agents is an Operate-mode extension of Herdr's native GPUI interface. It inherits the active Herdr theme and keeps the established compact, dark, information-first visual language; it does not introduce a separate product identity.

- Nine numbered slots fill automatically and remain spatially stable while their agents exist.
- Status is communicated by a short label and semantic color, with firmware lights mirroring the same state model.
- Assignment and mode controls remain subordinate to the slot list.

## Colors

Use Herdr's semantic theme tokens rather than fixed panel colors:

- `chrome` for the panel background.
- `foreground` for titles, agent labels, and controls.
- `muted` for transport text, instructions, empty states, and any status without a dedicated theme token.
- `dim` for unavailable status and the hardware hint.
- `raised` for an unselected slot selector and `selected` for the selected slot.
- `hover` for pointer-hover feedback on actions and candidates.
- `ansi1` for errors.

For other live states, use the matching Herdr theme key when present (`idle`, `working`, `done`, or `blocked`), falling back to `muted`. The firmware palette remains: unassigned off, idle dim white, working pulsing blue, unread completion green, needs-you pulsing amber, error red, and unavailable dim purple.

## Typography

Inherit Herdr's native font stack. The panel uses a restrained three-size hierarchy:

- **Body** (`13px`): panel default.
- **Control / row label** (`12px`): actions, candidate rows, primary slot labels.
- **Meta** (`11px`): transport state, slot status, instructions, and hardware hint.

The panel title uses Herdr's semibold treatment. Long agent labels truncate in assigned-slot rows; candidate rows may use the available scroll area.

## Layout

The panel is a full-size vertical flex container with `14px` padding and `12px` section gaps. Order: header and mode, bridge/error message, the key grid, the detail strip, the legend.

The key grid mirrors the keypad: three rows in numpad order (7 8 9 / 4 5 6 / 1 2 3) with `6px` gaps. Cells share the row width equally and are `68px` tall, with a `2px` stack of number, agent label and `State age`.

## Elevation & Depth

The mod applies no shadows. Depth comes from Herdr's tonal `chrome`, `raised`, `selected`, and `hover` surfaces.

## Shapes

Buttons and key cells use a `5px` radius. Key cells keep their grid position and height; content truncates rather than resizing them.

## Components

### Key cells

- The number is the stable key 1–9 and pulses like the LED for Working and Needs you; the border and state line use the state color. Labels never pulse.
- The label is the assigned agent, or **Empty** in `dim`. The state line is **Idle**, **Working**, **Unread**, **Needs you**, **Error** or **Unavailable**, followed by how long the agent has been observed in that state (`<1m`, `41m`, `6h`, `3d`).
- A disconnected/loading machine retains its saved assignment as **Unavailable**. A confirmed closed agent releases its key, which may then be filled by a waiting agent.
- Click jumps to the agent only for a key with a current address that is not unavailable; other keys have no click action.
- Right-click opens **Replace key N**: candidate rows `Key N/Waiting · label · address`. Assigning moves an agent rather than duplicating it. With no candidates, show **Agents appear here when they report status.**

### Detail strip and legend

- The detail strip describes the hovered key, else the knob-highlighted key (for 4 s), else the agent M4 would jump to: title, then program · space/tab · branch · folder · age, with **Show** and **Peek** for live agents.
- The legend states what the controls do now: M1's next mode; in agent mode with action firmware, M4's target (or nothing waiting) and the knob's highlight/jump/back; in number mode, knob volume; hold M5; other keys type.
- The runtime copy sets the Dock badge to the count of agents that need you or finished unread, and clears it at zero.

### Transport and state feedback

- Show the bridge message in `muted`. Replace it with **Cannot update keyboard: …** in `ansi1` when snapshot export fails.
- Raw terminal errors remain **Error**. A disconnected remote machine becomes **Unavailable** so it cannot retain a misleading active state.
- Desktop unread/seen state remains authoritative for completion status.

### Mode behavior

- The header action reads **Agent mode** while agent mode is enabled and **Number mode** while ordinary number entry is enabled.
- Mode changes and assignments share a revision. Ignore stale mode and selection commands so a previous mapping cannot act after either changes.
- A slot selection also checks the authoritative shared mode, a current address, and availability before focusing an agent.
- After M1 requests ordinary number entry, firmware immediately permits numbers and rejects old mode frames. The next authoritative state reconciles a concurrent rejected request after the bounded 1.5-second wait documented by the bridge/firmware contract.
- While agent mode is enabling, keys remain numbers until the status lights appear. If the heartbeat expires, the firmware clears the overlay and restores ordinary number entry.

## Do's and Don'ts

- **Do** preserve Herdr's active theme, native typography, and compact density.
- **Do** keep all nine slots visible, ordered, and spatially stable.
- **Do** preserve assignments during connection outages, release confirmed closed agents, and fill empty keys without moving surviving assignments.
- **Do** keep error and unavailable treatments distinct in both the panel and firmware lights.
- **Don't** add fixed brand colors, custom typefaces, gradients, shadows, or decorative identity elements to this mod.
- **Don't** reorder slots by urgency, status, or candidate order.
- **Don't** expose actions that cannot succeed, including Show for an empty or unavailable slot.
- **Don't** allow stale mode or slot commands to cross an assignment or mode revision.

## Seasonal variants

The `q0-holiday` and `q0-nativity` layouts are explicit, opt-in exceptions to the fixed-color and decoration rules above. Each look comes from its own theme file, so the mod still reads semantic tokens (`accent`, `ansi*`, `done` gold) rather than hex; `STYLES` in `mod/main.js` names which tokens each style uses and holds its 27-column art. They keep every control, the slot order, and Show/no-op rules; the art adds no new state, only renders the nine slot states (unassigned keys stay dark, unavailable is dim purple, distinct from errors in red).
