# Booth bridge

A small Node app for the booth PC. It reads OBS, ProPresenter and the X32 desk on the booth
network, read only, and sends short status messages to the Media hub over one outgoing
WebSocket. The hub's README, "Booth bridge", has the whole picture.

Status: built 2026-12-04, off until an admin switches each link on in the hub (Setup, "Booth
links").

## What it sends, and what it never sends

- OBS: connected, streaming, recording, dropped frames, plus stream and recording start and
  stop.
- ProPresenter: open or not, and the title of the presentation on screen. Never slide text or
  lyrics.
- X32: answering or not, the name of the scene last recalled, and whether the pastor's channel
  is on or muted. The bridge only asks the desk questions: it never sets anything, and never
  reads levels or audio.

No names, no IP addresses, no passwords. Those stay in `config.json` on this PC.

- ProPresenter also: the name of the loaded playlist and the titles of its presentations (every 30 seconds), never slide words.

## The one thing the hub can send

A short stage message for ProPresenter's stage display, and its clear (the hub's "Stage message" on the live screen). It arrives signed with the bridge secret, is checked for its signature, age (under a minute) and repeats, and is used only when `propresenter.allowStageMessage` is `true` in this PC's `config.json` (it is `false` unless you set it). It does `PUT` or `DELETE` on `/v1/stage/message` and nothing else. Nothing else is ever sent to OBS, ProPresenter or the desk.

## Install on the booth PC (Windows)

1. Install Node.js 22.4 or newer (LTS from nodejs.org).
2. Copy this `bridge` folder to the PC, for example `C:\crestview-bridge`.
3. Copy `config.example.json` to `config.json` and fill it in:
   - `hubUrl`: the sidecar's address ending in `/bridge` (Nathan has it).
   - `secret`: the `BRIDGE_SECRET` value. Or leave it empty and set the Windows environment
     variable `BOOTH_BRIDGE_SECRET` instead.
   - `obs`: `enabled`, the obs-websocket address (`ws://127.0.0.1:4455` when OBS is on this PC)
     and its password (OBS, Tools, WebSocket Server Settings).
   - `propresenter`: `enabled` and the address of ProPresenter's network API (ProPresenter,
     Settings, Network: switch on "Enable network" and note the port).
   - `x32`: `enabled`, the desk's IP address on the booth network, and `pastorChannel` (the
     channel number of the pastor's mic, 1 to 32; 0 leaves it out).
4. In PowerShell, from the folder: `node bridge.mjs --check`. It says what it would connect to
   and stops.
5. Open PowerShell with "Run as administrator", go to the folder and run
   `.\install-windows.ps1`. It adds a startup task that runs whether or not anyone is signed in
   and restarts within a minute if it stops. Output goes to `logs\bridge.log`.

To remove it: `.\install-windows.ps1 -Uninstall`.

## Try it without the gear

`node bridge.mjs --fake` plays a pretend Sunday (OBS starts streaming, the slides move through
an order, the desk recalls a scene). It still needs `hubUrl` and `secret`.

For the X32, test against an X32 emulator on a laptop (set `x32.host` to the laptop), never the
real desk until the booth network is ready.

## Tests

`npm test` (Node's own test runner, no installs). The tests use a fake OBS, a fake
ProPresenter server and a fake UDP desk.
