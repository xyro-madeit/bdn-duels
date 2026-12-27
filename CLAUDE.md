# BDN Duels

(AGENTS.md holds the same rules for ChatGPT / Codex and other agents: keep the two files in step.)

Browser arena shooter (Vite + Three.js), live at https://bdn-duels.vercel.app. Vercel redeploys on every push to `main`.

## Rules

- **Deploy only when the user says so**, with `python3 tools/ship.py "<what changed>"` (builds, commits everything, pushes). Never push otherwise.
- **Commit only when asked.**
- **Use supplied assets first.** Integrate the user's provided GLB, GLTF, textures, and other assets that the user owns or has permission to use. Treat the actual supplied file as the authoritative model for the requested skin. Preserve its geometry, proportions, materials, and details. Generate a new original model only when the user requests one or no suitable asset has been provided.
- Rivals (Roblox) numbers the user pastes are approximate targets, not exact specs.
- Crossroads comes from Roblox's MIT release: keep `public/licenses/crossroads-mit.txt` and the notice in `src/world/maps/crossroads.js`.
- Keep the user's personal info out of code, commits and outside requests.
- The user often follows along over Remote Control: end with the open question and its choices.

## Run and check

- `npm run dev` starts the dev server on http://localhost:5173. In the Claude app, use the preview named `bdn-duels`.
- `npx vite build` must pass before shipping (ship.py runs it too).
- `npm run check` (needs the dev server) photographs every weapon in hand: hold, fire/swing, reload, inspect and ability. It runs on a fake clock, so runs are pixel-identical, and it compares against `.checks/baseline/`.
  - Read `.checks/report.png` (changed shots outlined in red) and `.checks/report.txt`.
  - `-- --only scythe,knife` checks just those; `-- --skins` adds every skin.
  - `-- --accept` takes the run as the new baseline, after the user is happy with a change.
  - Run it after any viewmodel, model or weapon-def change, and look at the red shots before saying a change is done.
  - `-- --only a,b --part 1` keeps its own output, so several groups can run at the same time (a full `--skins` run in one go takes 6 minutes).
- `node tools/check/maps.mjs --only arena,harbor --gfx high` photographs and times maps. Add `--wide` for a view from above.
- `npm run clip -- <weapon> <action>` records one move frame by frame at exact 60 fps.
  - Actions: ability, fire, swing, inspect, reload, equip, idle, jump, run, slide, runjump (movement, for the arm sway). Options: `--skin id`, `--dur s`, `--fps n`, `--hud`.
  - Writes `.checks/clips/<name>.mp4` and a `_sheet.png` contact sheet.
  - Use it to judge timing and game feel, and to compare against the user's reference clips.
- `node tools/check/parkour_bot.mjs` (needs the dev server) has a bot play every parkour piece in the real game; `… 400 500` plays whole levels. Run it after changing parkour pieces, gaps or movement.
- `tools/check/lib.mjs` is the shared harness: `launch`, `openRange`, `equip`, `reset`, `sync`, `freeze`, `settle`. Build one-off scripts on it rather than from scratch.
- `.checks/` is gitignored.

## Where things are

- `src/main.js`: wiring, game loop hooks, the `window.BDN` debug handle.
  - Holds `debug`, `ws`, `vm`, `WEAPONS`, `proj`, `impacts`, `loop`, `startMatch`, `progress`, …
  - `BDN.debug.hold = {state, p}` freezes the item in hand at point `p` of an animation state.
- `src/core/loop.js`: fixed 120 Hz step, render every animation frame.
- `src/weapons/defs.js`: every weapon's stats and its `vm` block.
  - `vm.hip` is `[x, y, z]`; `itemScale` makes a bigger item that sits further out, so the hands look smaller.
- `src/weapons/weapons.js` is the weapon state machine. Ability durations live there.
- `src/weapons/models.js` builds models and the hold pose (`out.pose` Euler).
- `src/weapons/glb.js` loads the GLB models.
- `src/fps/viewmodel.js`: the in-hand rig (rig > holder > pose group > item, arms built from the pose) and every in-hand animation (`animMelee`, keyed tracks, …).
- `src/progression/skins.js`: `SKINS` per weapon and `SKIN_WEAPON`. Unlock levels are in `xp.js`. Wraps are in `wraps.js`.
- `src/world/maps/`: the maps.
- `src/fx/post.js`: how the world is drawn on screen (floor reflection, ambient occlusion, light shafts, bloom, motion blur, colour grade). `LEVELS` = high / medium / low; `settings.gfx` picks one, `auto` steps down when slow.
- `src/fx/surface.js`: normal / roughness / occlusion maps worked out from each block texture, plus `enhance()` (puddles, floor reflection, subsurface light, rim) and the soft shadows. `src/world/sky.js` + `looks.js`: sky, clouds, and each map's mood.
- `src/fx/particles.js`: one pooled GPU particle system, and the dust / snow / embers in the air. `impacts.js` uses it.
- `src/world/build.js` `mergeCells` splits heavy maps into 20 m cells so what is off screen isn't drawn.
- `src/game/soldier.js`: the characters. Arms bend to the weapon's grip points (`holdPose`, `reach`), legs have knees (`poseSoldier`), faces are in `FACES`.
- `src/ui/home.css` + `home.js`: the arcade lobby (art in `public/ui/`). `src/ui/arcade.css`: the same look for the HUD and every other screen; it loads last, so restyle there.
- `public/models/*.glb` are weapon and skin models.
  - Markers `left_hand` and `tip` are empties in the GLB.
  - Materials `M_Blade` / `M_Body` / `M_Furniture` / `M_Accent` are the parts wraps paint; `M_Glow` parts bloom while held.

## Models

### Supplied model integration

- For a model or skin request, inspect the provided files and existing `public/models/` assets before writing model-generation code. Match each requested skin to its corresponding supplied model by filename and inspect its mesh, materials, hierarchy, and markers.
- **Never silently substitute a procedural model, placeholder, primitive approximation, or unrelated mesh for a supplied model.** Use the actual asset through `src/weapons/glb.js` and register it in the existing weapon and skin definitions.
- Preserve vertex geometry, silhouette, proportions, UVs, textures, and materials. Only adjust grip position, orientation, scale, required material names, and attachment markers as needed for integration. Keep the original supplied file intact; apply fitting changes to a working copy.
- If an asset is missing or fails to load, identify the exact file and reason, then fix the loading or fitting issue. If the supplied asset cannot be used, report the blocker and ask before creating a replacement.
- Verify that the loader resolves the intended model path and that the requested skin renders in the actual in-game viewmodel, using a screenshot or contact sheet. Compare the rendered shape with the supplied model and inspect its grip and alignment before declaring the integration complete.
- Keep attribution and any applicable licenses accurate.

### Fitting and verification

- Fit an outside GLB with `python3 tools/fit_glb.py in.glb public/models/<id>.glb`.
  - Options: `--rename`, `--material`, `--rotate`, `--anchor`, `--offset`, `--empty`.
  - The origin is where the hand grips; y is up.
- After fitting, run `npm run check -- --only <weapon> --skins` and look at the shots.

## Notes

Longer notes (design ideas, references, to-dos) can live in an Obsidian vault. Link the important ones from here, because only this file is read automatically at the start of every session.
