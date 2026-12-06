# Chernobyl: Exclusion Zone — CrazyGames submission sheet

## Game title
Chernobyl: Exclusion Zone

## Short description (≈160 chars)
Fly into the Chernobyl Exclusion Zone, fight your way off the Unit 3 roof and descend into the abandoned power plant. Survive radiation, mutants and betrayal.

## Full description
A helicopter drops you on the roof of Unit 3, right next to the ventilation stack. You have an AK and a few magazines, and the Ravens are already shooting. These masked deserters stayed in the Zone after the cordon fell. Clear the roof, take the stairwell down and push into the dark corridors of the Chernobyl Nuclear Power Plant.

**Urban exploration horror.** The checkpoint crew that held the plant didn't make it out. Follow their trail through:
- the golden-panelled corridor;
- medical rooms with sheet-covered beds;
- a hallway buried in gas masks;
- the turbine hall, where the last soldiers made their stand;
- the reactor control room.

Blood on the walls, messages scrawled in Russian, fallen soldiers you can search for ammo. Old fluorescent tubes buzz and cut out for a second at a time, and some rooms have no light at all. Something drags a body out of the corridor in front of you. Something else is waiting above the turbines. A wounded soldier is still breathing in the dark: save him with your last medkit, take his ammo, or stay with him to the end.

**Survival shooter.** Start with an AK, then find a pistol, a shotgun and a scoped rifle, plus grenades, ammo, medkits and gas-mask filters. Your Geiger counter clicks faster near hot graphite, and every dose stays with you. Wear the mask in toxic rooms and take iodine to bring your dose down.

**A Zone that remembers.** Leave the plant and the whole Exclusion Zone opens up:
- Pripyat's Hospital No. 126 and Middle School No. 3.
- The Duga radar, the forests and the cooling towers.
- Old Petro's hut by the chimney smoke.

Help wounded stalkers, or let them die. Decide whom to trust: not everyone who offers to guide you means it.

**Strange creatures.** Husks drag themselves out of the dark and blind hounds hunt by sound. The Mask-born wait in the school's gas-mask room. Beneath the Elephant's Foot, something calls its flock.

Features:
- Cinematic 7-second helicopter intro, then straight into the fight on the reactor roof.
- Scripted scares, flickering lights and a dense urbex horror atmosphere inside the plant.
- A large open Zone with a day/dusk/night and storm cycle.
- Four multi-floor interiors (power plant, hospital, school, radar bunker).
- A story campaign with an ending, then free roam and New Game+.
- Artifacts, collectible documents and a daily supply crate.
- Full mobile touch controls.
- Autosave (cloud save via CrazyGames when signed in).

## Controls — Desktop
| Action | Key |
|---|---|
| Move | W A S D / Arrow keys |
| Look | Mouse |
| Shoot | Left mouse button |
| Aim down sights | Right mouse button |
| Reload | R |
| Sprint | Shift |
| Jump | Space |
| Crouch (toggle) | C |
| Interact / pick up / talk (hold for doors & consoles) | E |
| Switch weapon | 1–5 / Mouse wheel |
| Melee (knife) | V |
| Throw grenade | G |
| Flashlight | F |
| Gas mask on/off | H |
| Use medkit | Q |
| Use antirad | T |
| Inventory | Tab / I |
| Map | M |
| Pause | Esc / P |
| Dialogue choices | 1–4 |

## Controls — Mobile / touch
- **Left side:** virtual stick to move. Push it fully forward to sprint.
- **Right side:** drag to look.
- **Buttons:** FIRE, AIM (toggle), Reload, Jump, Crouch, Use, Switch weapon, Medkit, Flashlight, Mask, Grenade, Inventory, Map and Pause.

## Suggested tags
Horror, Shooter, FPS, Survival, Zombie, 3D, Atmospheric, Open World, Story, Exploration, Mobile

## Technical notes
- Engine: three.js r170 bundled with Vite. The total download is about 11 MB, and all assets ship in `dist/`.
- The CrazyGames SDK v3 is initialised on start (see `index.html` and `src/core/sdk.js`):
  - `loadingStart`/`loadingStop` wrap asset loading.
  - `gameplayStart`/`gameplayStop` follow pause, menus, death and the intro.
  - `happytime` fires on boss kills, artifacts and the ending.
  - The platform `muteAudio` setting is respected live.
  - Progress is saved with the SDK data module (with a localStorage fallback).
  - The game makes no ad calls, as fits Basic Launch.
- No external requests other than the SDK. No text input fields, and no links out of the game.
- Adaptive quality: the resolution scale, shadows and effects adjust to hold the frame rate. The quality tier is chosen from GPU and device class and can be changed in Settings.
- Stress test: open the game with `?bench=1`. It plays the heaviest sequences:
  - roof firefight;
  - storm horde;
  - transformer hall;
  - blackout scares;
  - stairwell;
  - boss fight;
  - mask room;
  - Duga at dusk.

  For each one it reports frame-time percentiles, stutters, shader programs compiled mid-play, draw calls, triangles and JS heap. Results from the last run:
  - No shaders compile mid-play. All of them are warmed at load or during the area transition.
  - Interior scenes render 0.5–1.2 M triangles, with props culled per spatial cell.
  - The JS heap holds steady at about 78 MB across all scenes.

  These were measured with software rendering, so absolute frame times must be checked on a real device.
- Preview videos are in `media/`:
  - `preview_landscape_1920x1080.mp4`
  - `preview_portrait_1080x1620.mp4`

  Both are ≤20 s, with no audio, no text, no black bars and no cursor.
