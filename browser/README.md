# Squish Pocket — browser prototype

An independent physics merge game inspired by Sobosuba, using original code and graphics. Merge matching numbers up to **4096** and keep settled blobs below the dotted line.

The **Cat paw cup / 猫爪杯** has a clear outer tumbler and a suspended,
paw-shaped inner chamber. Blobs settle into four rounded toes around solid
glass notches, revealing the paw as the cup fills. Normal progression places it after Three-neck flask
water (2048 in Two Combine, 2187 in Three Combine),
with independent saves, achievements and multiplayer support. Its base blob
size is 115%, or 138% effective in Three Combine. On
`squish-test.chemisgreat.online`, all nine bottles are available immediately
in Classic and Multiplayer, with no fabricated milestone records. The
official host retains normal progression. Run
`node --test tests/cat-paw-cup.test.js` for its collision and save checks and
`browser/tests/browser_cat_paw_cup_checks.py` for browser verification.

The preparation area holds three flat, deformable jelly blobs in a row. Tap any one to select it. Pull a blob downward to build shot force, then release to launch it from its own place in the row, not from the middle. Downward distance controls force: a short pull is gentle and a 180-unit pull reaches full force. A pull counts as charging when it moves down more than 4 units and its downward part exceeds 35% of its sideways part, so diagonal pulls toward the bottle charge too. The aiming guide appears as soon as charging starts, and the aim angle stays steady during the first 24 units of pull. Return to the starting height or cancel to stop; lifting above the starting point changes the gesture into preparation mode. The blob visibly stretches while charging, the force meter and guide update, and charging cannot cause a preparation merge.

Lift a blob upward to merge or rearrange it. Move across the preparation row and neighboring blobs slide into the vacated slots; release near the row to insert it in the highlighted position. Moving the middle blob to the right pushes the old right blob into the middle. Moving an end blob to the other end shifts both remaining blobs in order. Matching targets stay still so a lifted blob can contact them for synthesis. A lifted gesture never becomes a shot when lowered again. Releases far from the row return around the glass under the invisible attraction. Preparation bodies cannot be placed directly inside the bottle.

Ready blobs combine when a player-dragged blob touches a matching value, including throughout its return journey. Actual outline checks cover both directions, edge brushes, and fast swipes; a brief contact is retained across physics substeps. Unmatched contacts do not prevent a later match. Matching neighbors automatically combine and cascade after every shot, merge, rearrangement, swap, or restored save, so the middle differs from both sides once the row is ready. Equal outer values stay separate while the middle differs; shooting the middle makes those two values neighbors and they combine. Refill continues until three values are ready. At 4096, matching capped values occupy opposite sides of a different middle value. Preparation merges do not add points.

The **Shoot** button stays active throughout gameplay, including while blobs shift, return, or refill: hold to choose force, then release to launch the selected blob from where it currently sits in the preparation row (left, middle, or right). The launch point is kept above the opening, within x 94–266 and from the resting row at y 58 down to y 68 at full force. The aiming guide starts at the selected blob’s current outline and follows its motion as it returns to its place. A quick press is gentle; charging for 1.1 seconds reaches full force. While holding, slide left or right to turn the aiming arrow (110 px of travel reaches the widest angle). Sliding up or down by more than 8 px stops the timed charge and sets force directly from the current value: up adds force and down removes it, with 120 px covering the full range. Releasing at 0% after sliding cancels; a quick tap still fires gently. The larger Shoot button sits between ‹ and › buttons that select the ready blob to the left or right of the current one. Alternatively, start a drag inside the bottle to aim, move farther to increase force, and release to shoot; move above the glass to cancel. Keyboard: 1/2/3 select a blob, left/right aim, up/down choose force, and Space shoots. Every aiming method shares the same per-position limit: from the middle it is 55° either side of straight down; from a side slot, aiming toward the far side still allows 55°, but aiming toward the nearer rim narrows smoothly to 48° at 20 units from the center, 41° at 40, 26° at 63 and 14° at the outermost slot (86 units). A charging blob sinks up to 10 units below the row at full force, and the launch point follows it only in proportion to force. Aim limits are shared by all inputs. The original bottle keeps its wide opening and prior launch checks; the optional lab flask has narrower angled necks that can catch a shot. Launches stay at or below the resting row. Run `node tests/simulate-slot-limits.mjs` for the original bottle sweep, or `node --test tests/lab-flask.test.js` for the reference flask and its entry matrix.

Launches and side arrivals begin as area-preserving teardrop membranes, with a broad leading body and narrow trailing tip aligned to motion. Launch force and stiffness affect stretch; a small differential release velocity produces strain while preserving mean launch momentum. A transient rest-shape deformation relaxes with the chosen material, and the same particles respond to glass and other blobs. Full-power shots reach 1080 world units per second, 20% above the earlier 900. Larger board blobs use reduced relative inertia (effective mass grows with radius to the 1.6 power), and substantial glass/blob impacts retain 25% normal rebound. Low-speed contacts settle without added bounce. Preparation blobs retain their controlled contact response for dragging and placement. This is a stylized soft-body approximation, not a fluid dynamics solver.

Incoming values are uniformly random 2, 4, 8, 16, or 32, arriving from a random left or right side. Arrival impacts transfer momentum and deform neighboring membranes. Merge growth waits until source blobs touch; sources that start apart stretch toward each other while a gentler spring draws them together. On contact, a soft ring in the result’s color expands and fades over 0.45 s, 14 small sparks (result color and cream) burst from its edge for 0.55 s, and the merged blob flashes briefly. It then does a 0.5 s jelly pop: it starts stretched along the merge direction at 65% size, overshoots to about 115% at 0.12 s, and wobbles back to exactly full size. Grabbing, shooting, or refilling mid-pop snaps the result to full size and opacity. With reduced motion, preparation merges resolve without rings, sparks, or overshoot.

Bottle merges are not instant. When two matching blobs first touch, they fuse for 0.3 s: they stop pushing each other apart and are pulled together while still colliding normally with the glass and every other blob. The merged blob then appears at their midpoint, stretched along the pair, and grows from its sources’ size to full size over 0.3 s. Score is added once, when the merged blob appears. A fusing pair and a growing result are saved and resume mid-animation. With a reduced-motion preference, matching blobs merge on first contact at full size. All three ready choices remain controllable during preparation motion. Grabbing a blob retargets existing motion from its current pose instead of waiting or snapping it home. Shoot takes priority over an active preparation drag and accepts manual shots during refill/cooldown; stale events from the earlier gesture cannot fire again. Normal uninterrupted merge/arrival animations still play, and reduced-motion preferences shorten transitions. There is no incoming preview in the controls. Existing saves and settings are preserved.

The 360×420 playfield offers a **Your bottle** selector. **Original bottle** is the default and retains its original outline, broad mouth, rounded rectangular chamber, collision code, launch behavior, and capacity line. **Three-neck flask** is a separate vessel based on a laboratory reference: a wider round lower chamber with about 22% more playable area, a taller and wider frosted central joint, two narrower angled side joints, a 750 mL mark, and a writing patch. Its three openings have their own heights and angles, and the physics uses the same outline that is drawn. The ready row spreads to align with its mouths. Angled mouth crossings are tracked along real resolved particle paths; closed glass between necks blocks passage. Whole membrane edges are checked against the neck saddles and shoulders, so a body cannot bridge the intervening glass even when its particles are inside. Fully interior blobs are drawn through the vessel’s clipping path to keep smoothed curves clear of the glass. A shot whose center misses the openings into either gap tumbles outside and ends the round, even if its soft edges brush a neck. The fall remains visible before the results appear. Normal incoming values 2–32 enter from each slot at gentle, medium and full force in a 45-case test matrix. Side approaches get time to reach their lower openings before spill detection applies. Angled or oversized shots may catch the flask's glass. The original bottle keeps its prior aiming guarantees.

New players can select only **Original bottle**. Each bottle must personally reach **2048 in Two Combine** or **2187 in Three Combine** to unlock the next bottle. Progress follows the displayed order: Original → Original with water → Separating funnel → Conical flask → Separating funnel with water → Conical flask with water → Three-neck flask → Three-neck flask with water. The two rules progress independently. A total score, public record or milestone in a later bottle cannot skip an unfinished earlier step. Existing qualifying personal records and saved rounds count toward their steps. Locked bottles keep their saved piles until unlocked.

Each bottle saves its own round in this browser. Switching bottles saves the current pile before loading the other bottle's round, and returning to a saved round offers Resume. The chosen bottle survives reload. Older saves without a bottle ID restore to Original bottle; this also restores the original vessel for saves made during the replaced-bottle version. All eight bottle choices keep independent personal and world scores. The overall achievement history stays shared. Stiffness and viscosity stay locked for every bottle.

The sliders icon opens a read-only physics preview. Stiffness is locked at 10%, viscosity at 0%, and blob size at 150% for everyone. Existing saves adopt these fixed values while preserving the pile, score, and shots. Round pause, saved-resume, and game-over summaries show the current bottle’s personal best and world record, with the bottle name above the scores. The world record sits immediately to the right of Personal Best. Shared records refresh when a summary opens and show a dash until available.

Includes local save/resume, personal best, pause/restart, bottom left/right selection, sound toggle, accessible controls, reduced particle effects for reduced-motion preferences, responsive phone layout, and a home-screen manifest. Active play has no score cards or floating point labels. Round score and personal best appear only in pause, saved-resume, and game-over summaries. Touch-action settings and a non-passive capture-phase touch-end guard on Shoot suppress native rapid-tap zoom. Shoot stays natively enabled; paused, modal and ended states are guarded in code and exposed with ARIA. The viewport does not disable user scaling elsewhere. Blobs use deformable 24-particle membranes with edge elasticity, area pressure, and collisions against the actual outlines. They flatten on impact, wobble, and conform to neighboring blobs. Existing saves are migrated automatically. Browser storage is specific to the device, browser, and site origin. There is no cloud sync.

The crown button opens Achievements. Swipe horizontally between All bottles and the four bottle records to compare each bottle’s world high score, record holder, biggest merge, and your personal best. Tabs, arrow buttons, and keyboard navigation are also available. Older records without a bottle ID remain on All bottles; identifiable saved-round scores are recovered for their bottle. Shared records track the count of browser identities reaching 2048, the highest score and holder, and the biggest tile. Personal achievement history survives round restarts. The first holder keeps tied scores. The current world-record holder of any bottle gets a congratulations page and can write a message inside the game; the Worker sends it to the creator's configured inbox, with an optional reply email and one message per UTC day. These are casual, client-reported records; clearing browser data or changing devices creates a new identity. Email delivery requires Cloudflare sender setup and destination verification.

Serve `dist/` with any static HTTP server for browser-only play. No build or dependency installation is needed. To use shared achievements and the message API locally, run the Worker using `../cloudflare/README.md`; the Python server below cannot serve `/api/*` and the panel will clearly report that shared records are unavailable.

```sh
npm start
npm test
```

On iPhone, open the deployed link in Safari. Use Share → Add to Home Screen for a standalone view. No signed iPhone installation is needed for this version.

The separate native Swift project remains in the parent directory for later iPhone development.

Official phone URL: https://squish.chemisgreat.online/ . Test candidates go to https://squish-test.chemisgreat.online/ first. Use the shared source and the guarded commands in `../RELEASING.md`; the older private Sites preview is retained separately.


Two additional choices, **Original bottle · water** and **Three-neck flask · water**, retain the corresponding dry shape and opening geometry. Water applies buoyancy and drag to submerged interior particles, so blobs float near the surface and still merge. Strong entries dive deeper, make surface ripples, and throw droplets into the air. Gentle entries make smaller ripples without droplets. Droplets are visual effects and cannot cause game over. This is stylized water physics rather than a full fluid solver. Each water choice has its own Classic save, personal/world records, congratulations, and record-holder email permissions, and the Multiplayer host can select either water vessel.

The dry Three-neck flask world board starts fresh after the crowded-neck physics repair. Only new rounds started with this release compete on that board; older saved piles can still resume and improve personal achievements. Original, water-mode, and overall records retain their history. Achievements keeps all five swipeable panels.

The subsequent personal-score reset also clears every dry-flask personal best score, including browser-local bests. Merge milestones, overall history, Original/water scores, and saved piles remain. Only new epoch-2 rounds set fresh dry-flask personal/world scores; resuming an older pile does not re-import its score. Crowded-neck queries now use exact spatial indexes, and partially entered membranes conform to the angled closed glass.

## Three Combine

Choose **Two Combine** or **Three Combine** on the home page. Three Combine
starts with 1, 3 and 9; three equal touching blobs combine into the next power
of three (1 → 3 → 9 → 27 … 177,147). A connected chain of three counts; a pair
alone waits. Three equal ready-row values also combine and refill the row.
The milestone is 2,187. Both modes support all eight vessels and multiplayer.
Rooms retain their selected rule, and joining a room switches to its rule.
Home-page mode changes and cross-rule room joining update in place without
reloading the document. Each mode restores its own selected bottle and saved
pile; instructions, ready values, evolution and achievements follow that rule.

Three Combine uses `?merge=three`, separate browser save/profile keys and
separate shared scoreboards. Existing Two Combine records stay in their
original keys and tables. Publish candidates to the test site first.

Three Combine blobs use a 1.3 size multiplier for ready bodies, bottle physics
and the opponent preview. Older Three Combine saves resize once while retaining
scores, shot counts and merge progress; Two Combine keeps its original size.

The Three Combine restart clears personal achievements and shared
boards for every vessel, while retaining names, identities and archived old
records. Pre-restart piles remain playable with their round score, but only
fresh rounds count toward restarted achievements. Two Combine records retain
their history. The thank-you announcement for zzz's 65,610 score expires
automatically 48 hours after each site's release migration is applied.

Achievements also has its own Two Combine / Three Combine selector. It browses
each mode's personal scores, Top 5 boards and milestone without changing the
active round or multiplayer room. Names, champion pages and messages follow
the displayed board's mode; reopening Achievements starts with the game mode.

For solo play, tap a bottle card to show a blob and **Start game** inside that
same card. Tap the card again to start or resume its saved pile. Choosing a
different card moves the start control there. The bottle list and scroll
position stay in place, and choosing alone does not change saved rounds.

Player names containing “yuxiang” or Chinese characters pronounced yu + xiang
are reserved, ignoring tones, case and separators. This includes 余项、鱼香、宇翔
and traditional/polyphonic variants. New manual choices show a bilingual error;
old saved names fall back to the default. The server replaces reserved names in
old progress submissions with the default while retaining scores and identity.

Players receive a private 11-character recovery code automatically. The home
screen and Achievements show the code and a login form. One code restores both
combine modes' personal bests and bottle unlocks on another browser/device.
Logging into an existing code combines per-bottle score/tile maxima, keeps the
entered account's names and code, and invalidates the current account's code.
Unfinished rounds remain local. A code grants account access; keep it private.

Heated Lab uses the dry conical flask and Two Combine. The console controls
heating and magnetic stirring, and the game displays liquid volume and score.
Heated Lab personal bests stay in the browser.
