# Herdr × Keychron Q0 Plus

Turn a Keychron Q0 Plus into a nine-agent control surface for the **Herdr desktop app**. Keys 1–9 select agents; their RGB LEDs show live status. Empty keys fill automatically, while each existing agent keeps its number. VIA configuration and ordinary number entry remain available.

This uses Herdr desktop mods and `herdr-app` commands, backed by Herdr Core. It does not use the older `herdr` TUI.

For the build story and hardware lessons, read [Giving My Coding Agents Physical Keys: A QMK Numpad for Herdr](https://lumistlabs.ai/blog/coding-agents-physical-keys/).

## Requirements

- A **Keychron Q0 Plus**, connected by USB. This firmware targets `keychron/q0/plus`, not Q0, Q0 Max, or another keyboard.
- macOS, Python 3.10+, and the Herdr desktop app with `herdr-app` on your PATH.
- Herdr's mod APIs described in `~/.config/herdr-app/AGENTS.md` and `herdr.d.ts`, including `agents`, `terminals`, `machines`, `shared`, `setShared`, `readTextFile`, and `writeTextFile`.
- `dfu-util` and `dfu-suffix` for flashing/inspection, or QMK Toolbox. For Homebrew: `brew install dfu-util`.

The bridge targets the Q0 Plus raw HID interface: VID `3434`, PID `0131`, usage page `FF60`, usage `61`. It does not capture global keyboard input.

## Install

```sh
git clone https://github.com/sglyon/herdr-q0.git
cd herdr-q0
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Open Herdr, then install the personal mod and layout:

```sh
.venv/bin/python install_mod.py
```

This copies `mod/` into `~/.config/herdr-app/mods/q0-agents`, runs Herdr's native validator, and creates/switches to a personal `q0-agents` layout cloned from `main`. It preserves the shipped layouts and mods. It also creates a personal `q0-agents-sidebar` copy of Herdr's Agents mod and connects it only within the personal Q0 layout. Assigned agents show a compact Q0 number badge, including nested agents and the collapsed sidebar. Badges follow terminal addresses, so sorting and title changes do not change their meaning; number mode dims them. Re-running the installer updates this project's personal mods. `HERDR_APP_HOME` is supported for a non-default Herdr configuration directory.

The Q0 panel is collapsed by default. A **Q0** button at the right end of the tab bar, beside Files and Changes, opens it in the same side panel and closes it again; **Ctrl-Q** does the same while the Q0 layout shows. The installer adds that binding to the `layout:q0-agents` section of Herdr's `keys.json` only when the key is not already bound there, so Ctrl-Q no longer reaches terminal programs in this layout (XON, or Emacs quoted-insert). Change or remove the entry to free it. The button turns red when the panel cannot update the keyboard; hover it for the bridge status. That button hosts the controller, so the keypad and bridge keep working while the panel stays closed. Re-running the installer migrates the earlier fixed right column to this layout.

The installer also creates two seasonal versions of the same layout, each with its own night theme (`themes/q0-<name>.json`), monospace interface text, `[bracketed]` links, and ASCII art at the bottom of the sidebar. In both, the nine keys 1–9 are part of the art and light like the keypad (blue pulsing while working, gold when finished and unread, amber pulsing when it needs you); hover one for its agent, click it to jump there. The Q0 button shows a gold `N*` count of finished, unread agents.

- **`q0-holiday`**: Advent of Code style; green links, a garland tree whose ornaments are the keys, and presents.
- **`q0-nativity`**: midnight blue and gold; the Star of Bethlehem over the stable, its light on the manger, Mary and Joseph, and the keys as stars in the sky.

Everything else (Q0 panel, Ctrl-Q, keypad, bridge) works as in `q0-agents`. Switch with Ctrl-Shift-L or `herdr-app do layout.switch '{"name":"q0-nativity"}'`; re-running the installer keeps you on a seasonal layout if it is showing.

Herdr runs a mod only while the shown layout includes it, so the keypad works only in layouts that carry Q0. To add it to other personal layouts (for example [Board](https://herdr.dev/layouts/herdrdev/board)), pass their names: `.venv/bin/python install_mod.py --layouts board`. A layout cloned from Herdr's main layout gets the tab-bar button and side panel; any other layout gets a floating **Q0** button (bottom right; drag it anywhere, Herdr remembers the spot) that opens the panel as a dialog. Ctrl-Q works there too. Herdr's built-in layouts are refused because Herdr replaces them on start; clone one first. Reinstalling a layout from herdr.dev removes its button until you run the installer again.

Installation configures the panel to start and supervise the USB bridge automatically. It runs only while the panel exports fresh state; closing Herdr or removing the panel makes it exit once its heartbeat expires after three seconds; an in-flight USB or desktop command can delay process exit. The panel retries a stopped bridge every five seconds. No login service is required. Installation does not flash the keyboard. Pass `--app-path /path/to/Herdr.app` to the installer for a custom app location.

## After a Herdr update

Herdr preserves personal mod clones; it does not automatically merge new Agents-panel features into them. Refresh our personal sidebar from the newly installed Herdr version by running:

```sh
cd ~/src/herdr-q0
.venv/bin/python install_mod.py
```

Use your checkout path and pass `--app-path` again if the app bundle is in a custom location. The installer reads the current shipped `mods/agents/main.js`, applies the small extension in `install_sidebar.py`, copies our badge renderer/model, and validates the result with Herdr. It preserves Q0 assignments and mode and leaves the shipped Agents mod and other layouts unchanged. There is no firmware update in this process.

The repository stores the badge renderer and insertion patch, rather than a full frozen copy of Herdr's panel. Expected insertion points must match exactly once. If an update changes those points, installation stops with `Herdr Agents mod changed; review Q0 sidebar patch…` before replacing the sidebar code. Adapt `install_sidebar.py` against the new shipped source, run the tests/native validator, then reinstall. Do not patch Herdr's shipped mod directly or edit only the generated personal copy. The personal sidebar's owner marker records the upstream source hash used for the last installation.

## Back up your current configuration

Close VIA/Keychron Launcher and pause bridge management before configuration operations. A managed bridge exits promptly after pausing; stop any manually started bridge or optional service separately. Confirm `.bridge.lock` has no holder (`lsof -t ~/.config/herdr-app/mods/q0-agents/.bridge.lock`) before opening a USB configurator.

```sh
.venv/bin/python bridge_lifecycle.py pause
mkdir -p backups
.venv/bin/python via_config.py --backup backups/original-via.json
```

This sends only VIA read commands and saves all four layers, encoder mappings, macro contents, and layout options. It is a configuration backup, not a firmware dump. The utility refuses to overwrite an existing backup. Keep it local: macro contents can be personal. `backups/` is ignored by Git.

Download the official **Q0 Plus** recovery firmware and factory VIA definition from [Keychron's firmware page](https://www.keychron.com/pages/firmware-and-json-files-of-the-keychron-qmk-keyboards) before flashing.

## Flash the firmware

The repository includes a compiled image in `firmware/keychron_q0_plus_herdr.bin`, its ELF, corresponding source, and `build-manifest.json`. Verify the binary before use:

```sh
python3 - <<'PY'
import hashlib, json
from pathlib import Path
name = 'firmware/keychron_q0_plus_herdr.bin'
expected = json.loads(Path('build-manifest.json').read_text())['files'][name]
assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == expected
print('Firmware checksum matches')
PY
```

Enter bootloader mode on the Q0 Plus:

1. Unplug its USB cable.
2. Hold the **circle key** and reconnect USB.
3. Release the circle key. This bootloader shortcut is confirmed on the project owner's Q0 Plus.

Alternatively, the hardware reset button is accessible beneath the `0` / `.` keycaps; hold it while reconnecting USB. See [Keychron's Q0 Plus flashing instructions](https://keychron.be/pages/how-to-factory-reset-or-flash-your-qmk-via-enabled-keychron-q0-plus-keyboard).

Inspect the bootloader and confirm it is the intended Q0 Plus:

```sh
dfu-util -l
```

Then flash its internal-flash alternate interface. If multiple matching devices are present, use `-S YOUR_SERIAL` to select the Q0 Plus explicitly.

```sh
dfu-util -d 0483:df11 -a 0 -s 0x08000000:leave -D firmware/keychron_q0_plus_herdr.bin
```

Keep it connected until the download completes. The updater leaves bootloader mode afterward. Before starting the bridge, verify ordinary numbers and the volume knob work.

## App-managed bridge

With the Q0 panel installed, Herdr starts the bridge and checks it every five seconds. If the bridge crashes, the panel starts another. If Herdr quits/crashes or the panel is removed, the bridge detects its expired heartbeat and exits, releasing USB and restoring number mode. This follows the desktop panel, rather than Herdr Core, because the panel owns the assignments and mode. Core and your agents keep running independently.

After flashing or VIA maintenance, close the configurator and resume:

```sh
.venv/bin/python bridge_lifecycle.py resume
```

The panel should show `Keyboard ready · agent mode` (or number mode). Pause/resume does not reset assignments or toggle the chosen mode. An unplugged keypad is retried automatically while the panel remains active. To change checkout/app paths, pause, re-run `install_mod.py` from the new checkout with the desired `--app-path`, then resume. Runtime paths are stored locally in the installed mod's hidden `.bridge-config.json`.

For a manual diagnostic session, pause management first and wait for the bridge lock to be released, then:

```sh
.venv/bin/python bridge.py --probe
.venv/bin/python bridge.py --app-cli "$(command -v herdr-app)"
```

The probe must report `Q0H1 firmware verified`. Ctrl-C stops a manual bridge. It remains independent of app lifetime unless `--managed` is passed. Only one bridge instance can own USB at a time. `--app-path` accepts a custom Herdr bundle location.

### Optional login service

An alternative for an always-running bridge is the optional login service. This intentionally outlives Herdr; app-managed operation above is the default. Pause panel management before configuring it. Generate a launch agent for the current checkout location, install it, then start it:

```sh
.venv/bin/python configure_service.py generate
.venv/bin/python configure_service.py install
.venv/bin/python configure_service.py start
```

Generation checks `~/Applications/Herdr.app` and `/Applications/Herdr.app`. For another location, pass `--app-path /path/to/Herdr.app` to both `generate` and `install`.

Stop a manually running bridge before starting the service. `install` does not start it. To stop the service:

```sh
.venv/bin/python configure_service.py stop
```

The generated plist lives under ignored `.local/`; logs are hidden files in the installed mod directory. A failed app activation stays visible in the panel status until a subsequent action succeeds. If the checkout moves, stop the service, regenerate/reinstall it, then start it again.

## Controls and lights

| Control | Behavior |
| --- | --- |
| 1–9 | Open the assigned agent and bring Herdr forward |
| M1 | Toggle agent/number mode without switching the foreground app |
| M4 | Agent mode: jump to whoever needs you (Needs you first, then the oldest unread finished agent). Lit amber when someone does |
| Hold M5 | Temporarily enter ordinary numbers while held |
| Existing circle/Fn key | Existing lighting/media layer |
| Knob | Agent mode: turn to highlight a key (it blinks white), press to jump there; press without turning goes back to the agent you were on before. Number mode: volume, press mutes |

| Light | Agent state |
| --- | --- |
| Off | Unassigned |
| Dim white | Idle |
| Pulsing blue | Working |
| Green | Finished, unread |
| Pulsing amber | Needs your input |
| Red | Error |
| Dim purple | Assigned but unavailable |

Agent mode clears decorative lighting so status colors stand out. Number mode restores the prior RGB effect and on/off state, without saving temporary settings to EEPROM. Opaque stock keycaps show mostly edge glow; translucent MX-compatible keycaps make the colors easier to see.

### Automatic assignments and overflow

- Agents receive a key when they appear in Herdr's status-reporting agent data. With fewer than nine available agents, every available agent gets a key.
- Existing assignments stay fixed as agents change status or the list changes order. Empty slots fill in Herdr's terminal-list order.
- Closing/removing an agent, or its terminal returning to an ordinary shell, releases its key. A waiting agent fills the vacancy if one exists.
- Completing a turn is not closing an agent: its key stays assigned.
- Remote outages/loading retain existing slot reservations until the machine supplies authoritative state again. This avoids reshuffling during a connection failure.
- With more than nine agents, right-click a key in the Q0 panel and choose a **Waiting** agent to replace it. Other live assignments stay put.
- Selecting an agent that already has a key moves it; automatic filling preserves coverage of displaced agents when capacity allows.

Assignments persist in Herdr shared state. A wiped/replaced core can reuse terminal addresses; review assignments after resetting a core.

## VIA

The firmware retains four dynamic layers, macros, lighting controls, and encoder mapping. Pause management and wait for the bridge to exit while configuring VIA, then import `firmware/via-definition.json` through VIA's Design tab if automatic detection is unavailable.

- M1 is custom keycode `0x7E00` (Herdr mode toggle).
- M5 is `MO(2)`; layer 2 is initially transparent so it bypasses agent interception.
- Layer 3 is also initially transparent.
- Remapping a number key to a different action in VIA removes its agent-selection behavior. The status light remains tied to the physical number position.

The included build uses VIA protocol 13. Older factory firmware can use protocol 12. Firmware changes may reset EEPROM, and raw keycodes can differ between QMK versions. Do not blindly import old raw keycodes into a different firmware version.

QMK resets VIA settings whenever the firmware's build date stamp changes. `build.py` now builds with `SKIP_VERSION=yes`, which fixes that stamp, so later builds keep your VIA keys, macros and Fn layer. Flashing the first such build over an older dated build still resets them once: back up with `via_config.py --backup` before flashing and restore afterwards. **Q0: Needs me** (`0x7E01`) is a VIA custom key, on M4 by default, if you want it elsewhere.

For a rollback to matching factory firmware, stop the bridge, enter bootloader mode, flash the saved official recovery image, and restore the matching configuration:

```sh
.venv/bin/python via_config.py --restore backups/original-via.json --yes
```

Restore requires explicit `--yes`, refuses protocol/capacity mismatches, saves a safety backup, and reads every value back for verification. It restores configuration; it does not flash firmware.

## How it works

The native GPUI mod reads Herdr's reactive agent/terminal/machine data, reconciles nine persistent slot addresses, and exports an atomic hidden `.state.json` snapshot every 750 ms. Only transport uses a timer; agent data follows Herdr's render updates. Raw errors remain distinct from desktop attention state; unread completion uses Herdr's seen/unseen behavior.

The Python bridge verifies the custom USB handshake, sends status every 500 ms, and routes physical slot presses back to the mod's `agent.focus` command. Only slot-selection events activate Herdr; mode changes leave focus alone. It opens no network port and sends no messages to agents.

Assignments and mode changes share a revision. A press against an obsolete revision is rejected. After M1, number entry stays available until the mode acknowledgement; a rejected concurrent request reconciles to Herdr's authoritative mode after 1.5 seconds. The host rejects snapshots older than 3 seconds. The firmware independently expires a missing bridge after 2.5 seconds and returns to numbers. A swallowed press always has its release swallowed, including across disconnects.

The mod must be mounted in the active layout. Switching to a layout without it eventually returns the pad to ordinary numbers. A single panel copy should be mounted at a time.

## Tests

```sh
node --experimental-vm-modules --test tests/*.test.js
.venv/bin/python -m unittest discover -s tests -p 'test_*.py' -v
cc -std=c11 -Wall -Wextra -Werror -fsanitize=address,undefined -I tests tests/firmware_test.c -o /tmp/herdr-q0-test
/tmp/herdr-q0-test
herdr-app check ~/.config/herdr-app/mods/q0-agents
```

Tests cover automatic allocation, overflow/manual replacement, destruction, offline reservations, revisions, mode/focus behavior, bridge shutdown, VIA backup/restore emulation, and the actual firmware's status/key/LED logic with a hardware shim. Use Herdr's own `shot` command for native visual checks. Physical verification should include all assigned keys, status visibility, M1, held M5, USB reconnect, bridge-stop fallback, and real VIA configuration.

## Rebuild

The build is pinned to QMK commit `d194c077ed964195ec16d255c7a4b89a794cf03b`, target `keychron/q0/plus:herdr`. Follow [QMK's environment setup](https://docs.qmk.fm/newbs_getting_started) for the QMK CLI and ARM GNU toolchain. Keep build dependencies separate from the lightweight bridge virtual environment.

```sh
git clone --filter=blob:none https://github.com/qmk/qmk_firmware.git ../qmk_firmware
git -C ../qmk_firmware checkout d194c077ed964195ec16d255c7a4b89a794cf03b
git -C ../qmk_firmware submodule update --init lib/chibios lib/chibios-contrib lib/printf lib/lufa
python3 build.py --qmk-tree ../qmk_firmware --toolchain /path/to/arm-toolchain --dfu-tools /path/to/dfu-tools
```

`--toolchain` names the directory containing `bin/arm-none-eabi-gcc`; `--dfu-tools` names the directory containing `dfu-suffix`. The `qmk` CLI must also be on PATH. `build.py` copies the keymap, builds offline against the pinned checkout/submodules, and refreshes the binary and manifest. It has no flashing operation.

## Remove

Pause bridge management, stop any manual bridge/service, and switch back to the standard layout:

```sh
herdr-app do layout.switch --name main
```

Remove only the personal `q0-agents` mod/layout when no longer needed. If a login service was installed, stop it and remove `~/Library/LaunchAgents/dev.sglyon.herdr-q0.plist`. Agent terminals remain running. To remove the custom firmware too, flash the official Q0 Plus recovery image.

## Agent maintenance

[AGENTS.md](AGENTS.md) maps the code, behavioral invariants, and validation/deployment boundaries. The repository-local [herdr-q0-maintenance skill](.agents/skills/herdr-q0-maintenance/SKILL.md) adds focused runtime and hardware procedures for future agents. Keep this guidance with the checkout; no global skill installation is required to read and use it.

## License

The bridge, mod, helpers, and tests are MIT licensed. The QMK-derived firmware is GPL-2.0-or-later; see `firmware/COPYING`. Its corresponding modified source and pinned upstream reference are included.
