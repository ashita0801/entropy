import { formatTime } from './format';

interface TimelineProps {
  /** Distinct recorded event times, ascending. */
  readonly times: readonly number[];
  /** The time being viewed, or undefined for "now". */
  readonly viewAt: number | undefined;
  readonly onChange: (viewAt: number | undefined) => void;
}

/** Read-only rewind over recorded event times (D-07: a usable slider first). */
export function Timeline({ times, viewAt, onChange }: TimelineProps) {
  const position = viewAt === undefined ? times.length : Math.max(0, times.indexOf(viewAt));
  const status =
    viewAt === undefined
      ? 'Viewing now. Commands are enabled.'
      : `Viewing the recorded state at ${formatTime(viewAt)}. Read-only.`;

  return (
    <section className="panel" aria-labelledby="timeline-heading">
      <h2 id="timeline-heading">Timeline</h2>
      <input
        id="timeline"
        type="range"
        min={0}
        max={times.length}
        step={1}
        value={position}
        disabled={times.length === 0}
        aria-label="Timeline position"
        aria-valuetext={status}
        onChange={(event) => {
          const index = Number(event.target.value);
          onChange(index >= times.length ? undefined : times[index]);
        }}
      />
      <p id="timeline-status" role="status">
        {status}
      </p>
      {viewAt !== undefined && (
        <button type="button" onClick={() => onChange(undefined)}>
          Return to now
        </button>
      )}
    </section>
  );
}
