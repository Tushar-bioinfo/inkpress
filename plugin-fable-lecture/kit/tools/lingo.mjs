// V4 teaching-style word and pattern lists for planLint (data only; never printed whole).
// Kept separate from plan.mjs so zero-stale scans on agent-facing tool strings stay clean.

export const BRIDGE_CUES = /\b(now|next|then|so|but|yet|still|that|this|these|those|same|our|carry|bring|back|again|once|with|after|before|could|does|what|how|why|here|let us|both|first|when)\b/i;

export const STALE_PHRASES = /\b(the books call|most people guess|let['’]s dive in|here['’]s the kicker|the beauty is|mind-blowing|simply put|surprisingly|counterintuitively|paradoxically)\b/i;

export const LABEL_COLON = /^(?:step\s+\w+|the\s+(?:answer|result|rule|secret|key|trick|fix|catch)):\s/i;

export const CONDITIONAL_NICKNAMES = [
  { term: /\bdeviations?\b/i, nick: /\bgaps?\b/i, label: 'gap' },
  { term: /\bresiduals?\b/i, nick: /\bmiss(?:es)?\b/i, label: 'miss' },
];

const NUM_BASE = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)';
const NUM_ATOM = `(?:(?:minus|negative)\\s+)?${NUM_BASE}(?:[-\\s]${NUM_BASE})*`;
const OP_WORD = '(?:plus|minus|times|multiplied\\s+by|divided\\s+by|over)';
const RES_WORD = '(?:is|equals|gives|makes)';

/* (a) 3+ number words joined only by commas, "and" or "plus" */
export const RECITAL_LIST = new RegExp(`\\b${NUM_ATOM}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+(?:and|plus)\\s+)${NUM_ATOM}){2,}\\b`, 'i');

/* (b) number, operation word, number, then "is / equals / gives / makes" */
export const RECITAL_ARITH = new RegExp(`\\b${NUM_ATOM}\\s+${OP_WORD}\\s+${NUM_ATOM}\\s+${RES_WORD}\\b`, 'i');
