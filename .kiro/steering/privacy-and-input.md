---
inclusion: fileMatch
fileMatchPattern: ["apps/clockspire/src/**", "packages/entropy-ui/src/**", "apps/*/index.html", "apps/entropy-host/**"]
---

# Privacy and physical input

Applies to camera, microphone, gesture and pointer-effect code, and to page security policy.

- Camera and microphone are optional and stay off until the visitor presses a button. Never request them on page load or for a decorative effect.
- Processing is local. No frame or audio is recorded, stored or sent. MediaPipe is packaged locally (`pnpm prepare:camera`); its metrics upload is blocked by `connect-src 'self'` (DEC-18). Every page keeps that policy.
- No network request is needed at runtime. The offline e2e must keep passing.
- Input never changes domain state directly. A gesture, blow or pointer action produces either a validated command (through the same path as the matching button) or a typed view intent (for example "scrub the viewed time"). Catching or hovering changes nothing.
- Every physical interaction has a complete mouse, touch and keyboard equivalent.
- Stop camera and microphone tracks when the feature is turned off, hidden or unmounted.
- Thresholds are configurable. Values not measured on the owner's device are labelled "proposed, unmeasured" and never published as results (D-09, D-18). Device trials go in `docs/DEVICE_TRIAL.md`.
- No external AI runtime or API in the shipped app. `.kiro/` is development-time only and never imported by an app.
