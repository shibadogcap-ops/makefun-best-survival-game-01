// The valley clock: a full 24-hour cycle compressed into two real minutes.
// Day runs 06:00 -> 22:00, night 22:00 -> 06:00. A new day begins at dawn,
// and surviving to dawn of day VICTORY_DAY wins the game.

import {
  HOURS_PER_SECOND, DAY_START_HOUR, NIGHT_HOUR, VICTORY_DAY,
} from './config.js';
import { clamp, smoothstep } from './rng.js';

export function createClock() {
  return { day: 1, hour: DAY_START_HOUR, prevHour: DAY_START_HOUR };
}

// Advance the clock. Returns events: 'dawn' | 'dusk' | 'night-spawn' etc.
export function updateClock(G, dt) {
  const c = G.clock;
  c.prevHour = c.hour;
  c.hour += dt * HOURS_PER_SECOND;
  const ev = [];

  if (c.hour >= 24) {
    c.hour -= 24;
    c.prevHour = c.hour;
  }

  const wasDay = !isNightHour(c.prevHour);
  const isDay = !isNightHour(c.hour);
  if (wasDay && !isDay) {
    ev.push('dusk');
    G.audio.chime(false);
  }
  if (!wasDay && isDay) {
    // Crossing 06:00 upward is dawn of a new day.
    if (crossedHour(c.prevHour, c.hour, DAY_START_HOUR)) {
      c.day += 1;
      ev.push('dawn');
      G.audio.chime(true);
    }
  }
  return ev;
}

function crossedHour(from, to, h) {
  // Handles the wrap at midnight (from > to means we passed 24:00).
  if (from <= to) return from < h && to >= h;
  return from < h || to >= h;
}

export function isNightHour(hour) {
  return hour >= NIGHT_HOUR || hour < DAY_START_HOUR;
}

export function isNight(G) {
  return isNightHour(G.clock.hour);
}

// 0 = full daylight, 1 = deepest night. Smooth ramps around dusk/dawn.
export function darkness(G) {
  const h = G.clock.hour;
  let d = 0;
  if (h >= NIGHT_HOUR) {
    // 22:00 -> ~23:30 ramps to full dark
    d = smoothstep((h - NIGHT_HOUR) / 1.5);
  } else if (h < DAY_START_HOUR) {
    // dark until ~03:00, then fades to full light by dawn
    d = 1 - smoothstep((h - 3) / 3);
  }
  // Late-afternoon dimming before the lamps come out.
  if (h >= 19 && h < NIGHT_HOUR) {
    d = Math.max(d, smoothstep((h - 19) / (NIGHT_HOUR - 19)) * 0.4);
  }
  return clamp(d, 0, 1);
}

export function clockLabel(G) {
  const c = G.clock;
  const hh = Math.floor(c.hour);
  const mm = Math.floor((c.hour - hh) * 60);
  return `Day ${c.day}  ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function phaseLabel(G) {
  return isNight(G) ? 'Night — wolves hunt' : 'Day — gather and build';
}

export function victoryReached(G) {
  // day only increments when the clock crosses 06:00, so reaching day 5
  // means dawn of day 5 has arrived.
  return G.clock.day >= VICTORY_DAY;
}

// Warm orange sky tint amount for dawn/dusk (0..1).
export function duskGlow(G) {
  const h = G.clock.hour;
  let g = 0;
  if (h >= 17.5 && h < NIGHT_HOUR) g = Math.max(g, 1 - Math.abs(h - 18.6) / 1.4);
  if (h >= NIGHT_HOUR || h < 5.5) {
    const nh = h >= NIGHT_HOUR ? h : h + 24;
    g = Math.max(g, 1 - Math.abs(nh - 29.2) / 1.8);
  } else if (h >= DAY_START_HOUR && h < DAY_START_HOUR + 2) {
    g = Math.max(g, 1 - Math.abs(h - 6.8) / 1.6);
  }
  return clamp(g, 0, 1);
}
