import type { BossState, Line } from '../../../shared/api';
import type { Reaction } from '../../../shared/content-schema';

type Cue = {
  line: Line;
  bossState?: BossState;
  reactions: Reaction[];
};

function reply(
  text: string,
  eyes: BossState['eyes'],
  crackLevel: number,
  ...reactions: Reaction[]
): Cue {
  return {
    line: { speaker: 'boss', text },
    bossState: { eyes, crackLevel, halo: 1 - crackLevel / 5 },
    reactions,
  };
}

export const debate: Cue[] = [
  {
    line: {
      speaker: 'system',
      text: 'The hall falls silent.',
      surface: 'hall',
    },
    reactions: [],
  },
  reply('Show me the page.', 'closed', 0),
  reply('Wait. You read the footnotes?', 'open', 1, 'eyes'),
  reply('That issue came out a year later.', 'open', 0, 'smirk'),
  reply('You came all this way to agree?', 'open', 1, 'sheep'),
  reply('Whose bias are we talking about?', 'open', 2, 'projecting'),
  reply('I still have the last word.', 'wide', 3, 'eyes', 'gloat'),
  reply('I wrote that rule!', 'wide', 4, 'burst'),
  reply('One more page. Go on.', 'wide', 4),
];

export const gate: Cue[] = [
  {
    line: {
      speaker: 'system',
      surface: 'gate',
      text: 'Three voices guard the door.',
    },
    reactions: [],
  },
  {
    line: { speaker: 'lauda', text: 'Name your source.' },
    reactions: ['eyes'],
  },
  {
    line: { speaker: 'lauda', text: 'A footnote? Really?' },
    reactions: ['smirk'],
  },
  {
    line: { speaker: 'tersa', text: 'Who saw it happen?' },
    reactions: ['projecting'],
  },
  { line: { speaker: 'tersa', text: 'Another echo.' }, reactions: ['sheep'] },
  {
    line: { speaker: 'candela', text: 'Now make your case.' },
    reactions: ['burst'],
  },
  {
    line: { speaker: 'candela', text: 'Just as I thought.' },
    reactions: ['gloat'],
  },
];
