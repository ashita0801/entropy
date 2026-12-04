---
inclusion: fileMatch
fileMatchPattern: ["**/*.tsx", "**/*.css", "apps/entropy-host/public/**"]
---

# Accessibility and motion

Applies to every component and stylesheet.

- Every control is reachable and usable by keyboard, with a visible focus outline. Use real `<button>`, `<input>` and `<label for>` elements.
- Live results (accepted, duplicate, rejected) are announced in a polite live region; errors use `role="alert"`.
- Never rely on colour alone. Pair colour with text, a pattern or an outline (for example "projected, not recorded" plus a dashed border).
- Respect `prefers-reduced-motion: reduce`: no ambient animation, transitions or parallax; show any hidden exit or hint immediately.
- Nothing flashes more than three times a second. No sudden audio: sound plays only after the visitor's first click, effects stay quiet, and one Mute control (remembered across pages and reloads) silences everything.
- Text that carries meaning keeps readable contrast on its background.
- A playful or dark mode never traps the visitor: `Tab` always reaches a way out, and a reload restores the normal view.
- No horizontal overflow from 320 px to 1920 px (`apps/entropy-host/e2e/visual.e2e.mjs`).
- Historical and projected views are read-only: command controls are disabled away from Now.
