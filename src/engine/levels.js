// Shared by the board UI and the bot worker.
export const LEVELS = {
  casual: {
    label: 'Casual',
    blurb: 'Learning the ropes',
    maxDepth: 2,
    timeMs: 350,
    blunderChance: 0.22,
    openingMargin: 300,
    moveMargin: 65,
  },
  club: {
    label: 'Club',
    blurb: 'A steady rival',
    maxDepth: 3,
    timeMs: 850,
    blunderChance: 0,
    openingMargin: 250,
    moveMargin: 50,
  },
  sharp: {
    label: 'Sharp',
    blurb: 'Calculates further',
    maxDepth: 4,
    timeMs: 1700,
    blunderChance: 0,
    openingMargin: 60,
    moveMargin: 15,
  },
};

export const LEVEL_IDS = ['casual', 'club', 'sharp'];
