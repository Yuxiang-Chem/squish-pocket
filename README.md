# Squish Pocket

A soft-body physics merge game for phones. Shoot jelly blobs into a glass bottle, combine matching numbers up to **4096**, and rearrange or merge the three ready blobs before shooting.

**[Play in your browser](https://squish.chemisgreat.online/)**

**[Test the latest candidate](https://squish-test.chemisgreat.online/)**

All development now lives in this GitHub checkout. The old
`/Users/chem/SquishPocket` path points here, and a verified archive preserves its
older files. Releases go to the test site first; the official game changes only
when a tested version is explicitly promoted. See [the release workflow](RELEASING.md).

Choose **Classic** to play solo at your own pace, or **Multiplayer** to create or join a private two-player room with a six-character code (`GameRoom` Durable Object). Both modes let you choose the **Original bottle**, the **Three-neck flask**, or a **water-filled version of either shape**. Blobs float in the water; stronger shots dive below the surface and splash droplets into the air. Each bottle saves its own Classic round; the original bottle remains the default.

The browser version is the current playable game. A separate, earlier native iPhone prototype is included for future development; its gameplay differs from the browser version and it has not been built or installed on iOS.

## Run the browser game

Requires Node.js for tests and Python 3 for the static development server. No frontend build step is needed.

```sh
cd browser
npm start
```

Open <http://localhost:4173>. For local Multiplayer rooms and shared Achievements (`/api/*`), run the Cloudflare Worker dev server from `cloudflare/` instead (`npm run dev`). On iPhone, open the public game in Safari and use **Share → Add to Home Screen**.

Pull a ready blob downward to charge and release to shoot, or hold **Shoot**. While holding Shoot, slide horizontally to aim and vertically to adjust force. Lift a blob to merge or rearrange it; use the bottom arrows to select a neighboring blob. Stiffness is locked at 10% and viscosity at 0% for every player. The round summary shows the world record to the right of Personal Best. Blob size is fixed at 150%. Progress stays in the current browser's local storage.

In **Multiplayer**, the room host chooses the bottle and starts the match. Both players receive the same random seed in separate bottles, see live score updates and an on-demand opponent bottle preview, and the higher score wins once both rounds finish (with a 30-second reconnect grace period).

The crown button opens **Achievements**: the shared count of players who reach 2048, the world high score and holder, the biggest tile, and your personal records. Each browser counts once across rounds. The current world-record holder of any bottle gets a congratulations page and can write a message inside the game for delivery to the creator's inbox. Shared records and Multiplayer rooms need the Worker API; see [local development and deployment](cloudflare/README.md).

## Project layout

- `browser/dist/`: directly served HTML, CSS, JavaScript, and icons (`start-page.js` and `room-client.js` drive mode selection and multiplayer rooms).
- `browser/tests/`: Node simulation/client tests and Playwright browser checks.
- `cloudflare/`: Worker router (`api.js`), multiplayer room API and `GameRoom` Durable Object (`rooms-api.js`, `game-room.js`, `room-model.js`), D1 migrations, email handler, tests, and Worker deployment configuration.
- `SquishPocket/` and `SquishPocket.xcodeproj/`: earlier SwiftUI iPhone prototype.
- `Tests/`: native simulation checks.

See [browser details](browser/README.md), [browser verification](browser/VERIFICATION.md), and [native setup](NATIVE.md).

## Tests

```sh
cd browser
npm test
node tests/simulate-slot-limits.mjs

cd ../cloudflare
npm test
npm run test:rooms
```

The original bottle retains its 1,728-case launch sweep. The separate lab-flask tests include a 45-case entry matrix for normal values across all three slots and forces. Chromium and WebKit checks also passed during development. To run the Python browser checks, install Playwright and its Chromium/WebKit runtimes in a Python environment, keep the local server running on port 4173, then run the relevant `browser/tests/browser_*.py` script. Some scripts write screenshots under `/tmp/squish-pocket-qa/`.

Native checks and the remaining iOS validation limits are documented in [NATIVE.md](NATIVE.md) and [VERIFICATION.md](VERIFICATION.md).

## Deploy

Run `npm run deploy:test` from the repository root. The command runs checks,
migrates the isolated test database, deploys the test Worker, and verifies every
published game asset. `npm run deploy` also targets test. Official promotion uses
`npm run deploy:production -- --tested-version ID` after approval of that candidate.
See [release details](RELEASING.md) and [Cloudflare deployment](cloudflare/README.md).
Credentials, local hosting bindings, build outputs, and deployment archives are
excluded from this repository.

An independent project inspired by [Sobosuba](https://sobosuba.com/), with original code, graphics, and branding. It is not an official Sobosuba port and includes no Sobosuba source code or assets.

## Three Combine test mode

On the test site, choose **Three Combine** for 1 → 3 → 9 → 27 merges, or keep
**Two Combine** for the original rules. Three equal touching blobs form the
next value. Both rules work with all vessels and multiplayer, with separate
saved rounds and scoreboards. The Three Combine milestone is 2,187.

## Heated Lab test mode

On the test site, choose **Heated Lab**, select the dry **Conical flask**, and
tap **Start game**. Heated Lab uses **Two Combine**.

Use **Heating** to shrink blobs and turn the lost volume into liquid. Boiling
evaporates some of the pool, and **Open stir** attracts launched stir bars to
the bottom center to move floating blobs together. The round ends when the pool
fills the flask to the rim. Operating instructions are available before and
during play.

Heated Lab keeps its personal best in this browser, separate from Classic and
multiplayer records.

## Milestone totals

Achievements shows both unique players reaching the milestone and the total
number of milestone blobs created (2,048 in Two Combine; 2,187 in Three Combine).
The total counts repeated bottle and ready-row merges from this update onward;
old high scores cannot reconstruct historic merge counts. Existing boards stay
unchanged. Per-round UUIDs and monotonic counts prevent reloads, upload retries
and repeated submissions from inflating the total. Offline progress is saved
locally and uploaded in batches of at most 50 rounds. Three Combine totals use
the current achievement epoch, so archived rounds cannot refill a fresh season.
Migration `0012_milestone_totals.sql` only adds tables; it resets no records.

### Test-site physics controls

Only the public test site, https://squish-test.chemisgreat.online/, allows
players to change these parameters in **Settings**. The official site,
https://squish.chemisgreat.online/, keeps them locked at their defaults.

On the test site, use the settings icon to adjust blob size (40–200% base
size), stiffness (0–100%) and viscosity (0–100%) for the current round.
Continuing a saved round retains its custom values. **Restart** or **Start fresh**
automatically restores this candidate’s bottle defaults: 10% stiffness, 0% viscosity and
120% base size for Three-neck, 115% for conical, 100% for separating funnel, or 150% for
Original bottles. Water variants use the same defaults; Three Combine keeps
its additional 20% scale. Reset defaults applies the selected bottle's release-default
values immediately. Only test/local development exposes editable sliders;
official play and multiplayer always use fixed vessel defaults.


### Individual achievement boards

The “All bottles” summary tab is removed. Each of the eight bottle variants
keeps its own Top 5 board, with both combine modes and milestone totals
available. Existing shared scores and records are preserved.

Three Combine uses **1.2× (20% larger)** than the corresponding Two Combine
size for every bottle and water variant: Original 180%, Three-neck 144%, and
conical 138%, and separating funnel 120% effective size. Existing Three Combine saves
resize once from the previous 1.3× scale without clearing scores or records.


### Chinese / English and multiplayer entry

The interface defaults to Simplified Chinese. The menu's compact 中/En button
switches language with one tap without reloading; the browser remembers the choice in
`squish-pocket-language-v1`. Missing, invalid or blocked storage defaults to
Chinese. Translation covers menus, bottle cards, gameplay hints, dialogs,
settings, achievements and multiplayer status. Player names, room codes,
saved rounds and record identifiers keep their original values.

Classic, Heated Lab and Multiplayer share the in-card start flow. The first bottle tap
selects it and reveals **开始游戏 / Start game** inside that card. In Multiplayer,
the second tap creates a private room. The lobby then replaces the bottle grid;
the host can change the bottle before play. The host's Start game button becomes
available only after both players connect. Joining with a room code remains
available, and joining adopts the host's combine rule without a page reload.

This Chinese/multiplayer update is a test candidate. Promote it to official only
through the test-first workflow in `RELEASING.md` after release approval.

For new interface text, use canonical English as a `t()` key and add its Chinese
entry in `browser/dist/i18n-zh.js`. Keep player names, room codes and stored game
values out of translation. Update controlled dynamic views through
`onLanguageChange`; keep language switching independent of navigation.

Chinese interface copy uses **团子** for blobs. The home heading is always
“Find your kind of squish” in English, including when Chinese is selected.
Combine selectors use blob merge animations with accessible names and reduced
motion support. Keep Heated Lab on the test branch when preparing official releases.

The settings panel follows the selected bottle before play. Menu sliders are a
preview; in-game sliders affect the current round. Reset defaults uses the
selected vessel, and multiplayer stays fixed. Legacy default-looking 150%
settings (and old 100% conical/funnel defaults) upgrade once to the appropriate
vessel defaults without clearing the round’s score, shots or milestone ID.
Previous default-looking 115% funnel saves resize once to 100% base (including
water), preserving score, shots and milestone identity. Current custom values
survive continuation until a restart.
The mode previews share the game’s blob renderer, colours, faces and values
(2+2→4 and 1+1+1→3). They draw only while visible, at up to 30 fps, and remain
static with reduced motion. This candidate is test-first; official promotion
still requires an explicit publish request.


### Official water-conical record season

The official **Two Combine / Conical flask · water** Top 5 and per-bottle personal
bests restarted on 2026-11-05. Start a new round to compete on the fresh board;
older saved rounds remain playable but cannot restore a pre-reset score.
The dry conical flask, Three Combine, test-site records, overall personal bests,
player identities and milestone totals keep their previous values.

`0013_water_conical_record_season.sql` adds an isolated score table and read view;
it deletes no records on either site. The official Two API and browser use
water-conical record epoch 2. The one-time, explicitly authorized production
operation is `cloudflare/operations/reset-official-water-conical-two.sql`.
It clears only that bottle's Two Combine scores and excludes legacy writes
from its holder triggers. Never apply that operation to test or repeat it after
fresh scores have been earned. The private pre-reset export and verification
are archived under `.releases/reset-water-conical-two-2026-11-05/`.

### Official sequential bottle unlocks

Each bottle now unlocks only the next at 2048 in Two Combine or 2187 in Three
Combine. Both Three-neck flask versions are last. The official update preserves
fixed physics, current achievements and saved progress. Heated Lab remains on test.

### Official reserved player names

Names containing yuxiang or Chinese yu + xiang readings, including 宇翔他爹、
余项、鱼香 and 宇翔, are reserved across tones/case/separators. The official server
normalizes old clients' name submissions to the default while preserving scores.
Public leaderboards mask matching legacy names, and new name fields reject them.
