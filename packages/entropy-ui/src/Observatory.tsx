import type { CSSProperties } from 'react';
import { DAY_MS, HOUR_MS, timeMode } from './world';

export const OBSERVATORY_PAST_DAYS = 7;
export const OBSERVATORY_FUTURE_DAYS = 14;

interface ObservatoryProps {
  /** The live clock reading used for this render. */
  readonly now: number;
  /** The time being viewed, or undefined for now. */
  readonly viewAt: number | undefined;
  readonly onChange: (viewAt: number | undefined) => void;
  readonly formatTime: (ms: number) => string;
}

/**
 * The Observatory of Turning: one slider from 7 days ago to 14 days ahead, in hours.
 * Past reconstructs recorded state (read-only); future is a projection from the same events
 * (hypothetical, read-only). Returning to now restores the factual state exactly.
 */
export function Observatory({ now, viewAt, onChange, formatTime }: ObservatoryProps) {
  const mode = timeMode(viewAt, now);
  const offsetHours = viewAt === undefined ? 0 : Math.round((viewAt - now) / HOUR_MS);
  const status =
    mode === 'now'
      ? 'Viewing now. Commands are enabled.'
      : mode === 'past'
        ? `Viewing the recorded state at ${formatTime(viewAt!)}. Read-only.`
        : `Projecting to ${formatTime(viewAt!)}. Hypothetical: nothing shown for this time has happened. Read-only.`;
  const offsetLabel =
    offsetHours === 0 ? 'Now' : `${offsetHours > 0 ? '+' : '−'}${formatOffset(Math.abs(offsetHours))}`;

  return (
    <section className={`observatory observatory-${mode}`} aria-labelledby="observatory-heading" data-time-mode={mode}>
      <Armillary turnDeg={offsetHours * 1.5} mode={mode} />
      <div className="observatory-head">
        <h2 id="observatory-heading">Observatory of Turning</h2>
        <span className="observatory-offset" aria-hidden="true">
          {offsetLabel}
        </span>
      </div>
      <div className="observatory-track">
        {/* The dial face: recorded past, the present mark, projected future. Decorative; the slider carries the meaning. */}
        <div className="observatory-zones" aria-hidden="true">
          <span className="zone zone-past">Recorded</span>
          <span className="zone-now" />
          <span className="zone zone-future">Projected</span>
        </div>
        <input
          id="timeline"
          type="range"
          min={-OBSERVATORY_PAST_DAYS * 24}
          max={OBSERVATORY_FUTURE_DAYS * 24}
          step={1}
          value={offsetHours}
          aria-label="Observatory time, in hours from now"
          aria-valuetext={`${offsetLabel}. ${status}`}
          onChange={(event) => {
            const hours = Number(event.target.value);
            onChange(hours === 0 ? undefined : now + hours * HOUR_MS);
          }}
        />
        <div className="observatory-scale" aria-hidden="true">
          <span>−7 days</span>
          <span className="observatory-present">Now</span>
          <span>+14 days</span>
        </div>
      </div>
      <p id="timeline-status" role="status">
        {status}
      </p>
      {mode !== 'now' && (
        <button type="button" className="return-now" onClick={() => onChange(undefined)}>
          Return to now
        </button>
      )}
    </section>
  );
}

/**
 * A CSS 3D armillary sphere. Decorative (aria-hidden). Its orientation follows the Observatory
 * offset, so turning time turns the mechanism; a slow idle spin is removed under reduced motion.
 */
function Armillary({ turnDeg, mode }: { readonly turnDeg: number; readonly mode: string }) {
  return (
    <div className={`armillary armillary-${mode}`} aria-hidden="true" style={{ '--turn': `${turnDeg}deg` } as CSSProperties}>
      <div className="armillary-tilt">
        <div className="armillary-spin">
          <span className="ring ring-equator" />
          <span className="ring ring-meridian" />
          <span className="ring ring-meridian-2" />
          <span className="ring ring-ecliptic" />
          <span className="ring ring-tropic" />
          <span className="ring ring-tropic-2" />
          <span className="armillary-core" />
          <span className="orbit orbit-1"><span className="planet" /></span>
          <span className="orbit orbit-2"><span className="planet" /></span>
          <span className="orbit orbit-3"><span className="planet" /></span>
        </div>
      </div>
    </div>
  );
}

function formatOffset(hours: number): string {
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (days === 0) return `${rest} h`;
  return rest === 0 ? `${days} d` : `${days} d ${rest} h`;
}

export const OBSERVATORY_RANGE_MS = { past: OBSERVATORY_PAST_DAYS * DAY_MS, future: OBSERVATORY_FUTURE_DAYS * DAY_MS };
