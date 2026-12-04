import type { WorldState } from '@entropy/core';
import { selectNyxaraCue } from '@entropy/world';
import type { CSSProperties } from 'react';
import archiveArt from '../assets/env/clockspire-panorama-960.webp';
import { NyxaraPortrait } from './characters/NyxaraPortrait';
import { GoldCorner, GoldDivider } from './Ornaments';

export interface ThresholdProps {
  readonly state: WorldState;
  readonly onEnter: () => void;
  readonly onSkip: () => void;
}

/** Fixed positions for drifting motes: deterministic, decorative, disabled under reduced motion. */
const MOTES = [
  [8, 0], [19, 6], [27, 11], [38, 3], [46, 14], [57, 8], [66, 1], [74, 12], [83, 5], [92, 9],
] as const;

/**
 * A short local Threshold for Clockspire: Nyxara and the approved opening line.
 * It is not modal; the working app stays reachable below it. No audio.
 */
export function Threshold({ state, onEnter, onSkip }: ThresholdProps) {
  const cue = selectNyxaraCue({ state, scene: 'threshold', historicalView: false });

  return (
    <section
      id="threshold"
      className="threshold"
      aria-labelledby="threshold-heading"
      style={{ '--threshold-scene': `url(${archiveArt})` } as CSSProperties}
    >
      <div className="threshold-atmosphere" aria-hidden="true">
        {MOTES.map(([left, delay]) => (
          <span
            key={left}
            className="mote"
            style={{ left: `${left}%`, animationDelay: `-${delay}s` } as CSSProperties}
          />
        ))}
      </div>
      <GoldCorner className="corner tl" />
      <GoldCorner className="corner tr" />
      <GoldCorner className="corner bl" />
      <GoldCorner className="corner br" />

      <div className="threshold-stage">
        <div className="threshold-figure">
          <NyxaraPortrait expression={cue.expression} className="threshold-portrait" />
        </div>
        <div className="threshold-text">
          <h2 id="threshold-heading">The Threshold</h2>
          <GoldDivider />
          {cue.dialogueText && (
            <figure className="dialogue">
              <blockquote id="threshold-line" data-dialogue-key={cue.dialogueKey ?? undefined}>
                <p>{cue.dialogueText}</p>
              </blockquote>
              <figcaption>Nyxara, the Last Archivist</figcaption>
            </figure>
          )}
          <div className="threshold-actions">
            <button type="button" id="threshold-enter" onClick={onEnter}>
              Enter Clockspire
            </button>
            <button type="button" id="threshold-skip" className="secondary" onClick={onSkip}>
              Skip introduction
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
