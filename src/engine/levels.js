// Shared by the board UI and the bot worker.
export const LEVELS = {
  casual: {
    label: 'Casual',
    blurb: 'Learning the ropes',
    maxDepth: 2,
    timeMs: 400,
    blunderChance: 0.28,
  },
  club: {
    label: 'Club',
    blurb: 'A steady rival',
    maxDepth: 3,
    timeMs: 900,
    blunderChance: 0,
  },
  sharp: {
    label: 'Sharp',
    blurb: 'Calculates further',
    maxDepth: 4,
    timeMs: 1800,
    blunderChance: 0,
  },
};

export const LEVEL_IDS = ['casual', 'club', 'sharp'];
