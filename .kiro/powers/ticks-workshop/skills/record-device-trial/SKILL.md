---
name: record-device-trial
description: Record a real camera or microphone trial of an ENTROPY physical interaction (Hand of Time pinch or swipe, candle blow) so that only measured results are ever published.
---

# Record a device trial

Use when the owner tries a physical interaction on the owner's own laptop, or when a threshold is changed.

1. Before the trial, write the thresholds in use and label them "proposed, unmeasured" in `docs/DEVICE_TRIAL.md`.
2. Record conditions: laptop, OS, browser and version, camera or microphone name and resolution, lighting, distance, hand used, background noise.
3. Record what was counted, by whom and how (for example "owner counted about 40 pinches; the page detected 34"). Keep the owner's own counts separate from the page's measurements.
4. Record page measurements only from the page's own output (loop rate, inference time, detections, false triggers). Never estimate.
5. Note anything unexplained as an open question instead of guessing a cause.
6. Only after a trial may a number appear in the README, blog post or video, always with its conditions. Unmeasured numbers use `[MEASURE: ...]` placeholders.
7. If a threshold changes because of the trial, record old and new values and the reason in `docs/DECISIONS.md`.

Privacy: never save frames, images or audio from a trial.
