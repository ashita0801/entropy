import { useMemo } from 'react';

/**
 * Owner: gibberish writing drifting through the Lightless Hour, left, right, up and down: plain letters
 * (not glowing), in long lines and whole paragraphs, in each realm's own half-language. It lies in the
 * dark itself, so you only read it where your candle falls. Decoration only: click-through,
 * transform-only animation, hidden under reduced motion.
 */
const SYLLABLES: Record<'clockspire' | 'gilded', readonly string[]> = {
  clockspire: ['tic', 'toc', 'hor', 'lat', 'chro', 'nae', 'dial', 'ver', 'mun', 'ae', 'sec', 'ond', 'xii', 'ul', 'tem', 'pus', 'rae', 'lo'],
  gilded: ['aur', 'debt', 'tith', 'ledg', 'mor', 'vex', 'coin', 'ow', 'ae', 'sum', 'dra', 'chm', 'gild', 'ex', 'pend', 'ur', 'oss', 'ia'],
};
const WORDS: Record<'clockspire' | 'gilded', readonly string[]> = {
  clockspire: ['later', 'tomorrow', 'not yet', 'the hour', 'again', 'forgotten', 'soon', 'wait', 'tick', 'tock', 'postponed', 'the last hour', 'one more day'],
  gilded: ['owed', 'unpaid', 'interest', 'renewal', 'one more month', 'overdue', 'the ledger', 'spent', 'debt', 'tithe', 'gold', 'never cancelled', 'small sums'],
};

function sentence(rand: () => number, realm: 'clockspire' | 'gilded', words: number): string {
  const syl = SYLLABLES[realm];
  const real = WORDS[realm];
  const out: string[] = [];
  for (let i = 0; i < words; i += 1) {
    if (rand() < 0.28) { out.push(real[Math.floor(rand() * real.length)]!); continue; }
    const n = 1 + Math.floor(rand() * 3);
    let w = '';
    for (let j = 0; j < n; j += 1) w += syl[Math.floor(rand() * syl.length)];
    out.push(w);
  }
  const s = out.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1) + (rand() < 0.7 ? '.' : '…');
}

export function LightlessGlyphs({ realm }: { realm: 'clockspire' | 'gilded' }) {
  const lines = useMemo(() => {
    let seed = realm === 'gilded' ? 7 : 3;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 34 }, (_, i) => {
      const paragraph = rand() < 0.4;
      const text = paragraph
        ? Array.from({ length: 2 + Math.floor(rand() * 3) }, () => sentence(rand, realm, 6 + Math.floor(rand() * 8))).join(' ')
        : sentence(rand, realm, 5 + Math.floor(rand() * 9));
      const angle = rand() * Math.PI * 2; // any direction
      const dist = 25 + rand() * 45; // owner: moving at a speed, across the dark
      return {
        key: i,
        paragraph,
        text,
        style: {
          left: `${Math.round(rand() * 80)}%`,
          top: `${(rand() * 96).toFixed(1)}%`,
          fontSize: `${(0.95 + rand() * 0.9).toFixed(2)}rem`,
          ['--dx' as string]: `${(Math.cos(angle) * dist).toFixed(1)}vw`,
          ['--dy' as string]: `${(Math.sin(angle) * dist * 0.8).toFixed(1)}vh`,
          ['--rot' as string]: `${Math.round((rand() - 0.5) * 16)}deg`,
          animationDuration: `${(6 + rand() * 8).toFixed(1)}s`,
          animationDelay: `${(-rand() * 14).toFixed(1)}s`,
        },
      };
    });
  }, [realm]);
  return (
    <div className={`lightless-glyphs realm-${realm}`} aria-hidden="true">
      {lines.map((g) => (
        <p key={g.key} className={g.paragraph ? 'is-paragraph' : 'is-line'} style={g.style}>
          {g.text}
        </p>
      ))}
    </div>
  );
}
