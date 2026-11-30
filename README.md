# Emberlight Vale

A lone settler wakes in a pine valley. By day, gather wood, stone and berries;
craft tools and build a campfire and walls. When the sun drops, the wolves
come out of the treeline. Survive to dawn of Day 5 to win.

Plain HTML5 canvas + ES modules — no libraries, no network, no build step.
Everything is procedural: the valley, the sprites, the sound.

## Play

Serve the folder and open it in a browser:

```sh
node serve.ts          # http://localhost:8080
```

Or just open `game/index.html` directly.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move (Shift to sprint) |
| E / left click | Gather, chop, mine, pick — or eat when nothing is in reach |
| Space / left click | Attack a wolf with the axe |
| C | Craft menu (torch, cooked berries, bandage) |
| B | Build menu (campfire, wooden wall, workbench) |
| 1–5 | Hotbar (2 toggles the torch, 5 eats) |
| M | Mute |
| R | Restart after death or victory |

## Systems

- **Day/night cycle** — 24 hours in two real minutes; dusk at 22:00, dawn at
  06:00. The sky dims and a night grade falls over the valley.
- **Vitals** — health, hunger and stamina. Hunger always drains (slower near
  a campfire); starving drains health. Well-fed settlers regenerate.
- **Gathering** — chop trees for wood, mine stones, pick berries. Nodes
  deplete and regrow over time.
- **Crafting** — torch (1 wood), cooked berries and bandages (2 berries
  each) in the C panel.
- **Building** — campfire (light, warmth, scares wolves), wooden walls
  (wolves cannot pass), workbench — placed with a ghost preview in the B
  menu.
- **Wolves** — they spawn at the treeline after dusk, one more each night,
  hunt by scent, and are slowed or frightened by firelight. Kill them with
  the axe or drive them off with a torch and campfire.
- **Determinism** — `?seed=N` replays the same valley; `?shot=<name>` stages
  a deterministic screenshot scene for the dossier shots.

## Badges

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/shibadogcap-ops/makefun-best-survival-game-01/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/shibadogcap-ops/makefun-best-survival-game-01/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
