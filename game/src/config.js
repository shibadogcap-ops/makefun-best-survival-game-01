// Every tuning knob for Emberlight Vale lives here so balance is one file deep.

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const WORLD_W = 2600;
export const WORLD_H = 1800;

export const PLAYER_RADIUS = 14;
export const PLAYER_SPEED = 175;
export const PLAYER_SPRINT_MULT = 1.45;

export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 22;      // per second while sprinting
export const STAMINA_REGEN = 20;      // per second while not sprinting
export const SPRINT_MIN = 8;          // stamina needed to start a sprint

export const HP_MAX = 100;
export const HUNGER_MAX = 100;
export const HUNGER_DRAIN = 0.34;     // per second, always
export const HUNGER_DRAIN_FIRE = 0.22;// per second while warmed by a campfire
export const STARVE_DPS = 2.2;        // hp lost per second at 0 hunger
export const HP_REGEN = 1.6;          // per second when well fed
export const HP_REGEN_HUNGER = 55;    // hunger needed for regen

export const BERRY_FOOD = 18;
export const COOKED_FOOD = 42;
export const BANDAGE_HEAL = 35;

// The clock: one in-game hour every HOURS_PER_SECOND real seconds.
export const HOURS_PER_SECOND = 1 / 5;
export const DAY_START_HOUR = 6;      // dawn: a new day begins
export const NIGHT_HOUR = 22;         // dusk: wolves come out
export const VICTORY_DAY = 5;         // survive to dawn of this day
export const DAY_LENGTH_SECONDS = 24 / HOURS_PER_SECOND; // 120 s per full cycle

export const GATHER_RANGE = 78;
export const ATTACK_RANGE = 70;
export const SWING_TIME = 0.38;
export const SWING_STAMINA = 6;
export const AXE_DAMAGE = 16;
export const PLAYER_HURT_CD = 0.6;

export const NODE_REGROW_SECONDS = 55;
export const TREE_WOOD = 4;
export const STONE_AMOUNT = 4;
export const BUSH_BERRIES = 3;

// Costs, shared by the craft panel (tools/food) and build menu (structures).
export const RECIPES = {
  torch:     { name: 'Torch',        cost: { wood: 1 },                 desc: 'Carry a small flame: lights the dark, slows wolves.' },
  cooked:    { name: 'Cooked Berries', cost: { berries: 2 },            desc: 'Eat for +42 hunger. C in menu to cook.' },
  bandage:   { name: 'Bandage',      cost: { berries: 2 },              desc: 'Restores 35 health. C in menu to craft.' },
};

export const BUILDABLES = {
  campfire:  { name: 'Campfire',  cost: { wood: 5, stone: 3 }, w: 56, h: 56, desc: 'Light, warmth, and wolves keep their distance.' },
  wall:      { name: 'Wooden Wall', cost: { wood: 4 },        w: 44, h: 44, desc: 'Blocks wolves (and you) from passing.' },
  workbench: { name: 'Workbench', cost: { wood: 6, stone: 2 }, w: 64, h: 44, desc: 'A sturdy frame for future projects.' },
};

export const WOLF_HP = 42;
export const WOLF_SPEED = 128;
export const WOLF_DAMAGE = 11;
export const WOLF_ATTACK_RANGE = 30;
export const WOLF_ATTACK_CD = 1.1;
export const WOLF_FIRST_NIGHT = 2;
export const WOLF_PER_DAY = 1;       // extra wolves each night
export const WOLF_MAX = 8;
export const WOLF_AGGRO = 340;       // sight range at night
export const WOLF_DAWN_FLEE = 200;   // they run when the sun returns

export const LIGHT_TORCH_RADIUS = 150;
export const LIGHT_FIRE_RADIUS = 250;
export const WOLF_FIRE_SLOW = 0.35;  // speed multiplier inside firelight
export const WOLF_TORCH_SLOW = 0.6;
