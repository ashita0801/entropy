import { scrubIntent, type ScrubIntent } from './swipe';

/**
 * Non-camera test path for the day-scrub. It sends the same view intent a camera swipe sends,
 * through the same handler, so the Observatory step can be checked without a webcam.
 * It proves the scrub path, not that the camera gesture is detected.
 */
export function ScrubTester({ onScrub }: { readonly onScrub: (intent: ScrubIntent) => void }) {
  return (
    <div className="row scrub-tester" role="group" aria-label="Move one day without the camera">
      <span className="note">Without the camera, move one day at a time:</span>
      <button type="button" onClick={() => onScrub(scrubIntent('back', 'test'))}>
        One day back
      </button>
      <button type="button" onClick={() => onScrub(scrubIntent('forward', 'test'))}>
        One day forward
      </button>
    </div>
  );
}
