# Mobile use, wave study first (U47)

Owner, 2026-12-25: *"Tee yksinkertainen ratkaisu myös mobiilikäytön mahdollistamiseksi. Prioriteettinä ehkä alueanalyysi eli waves analyysi jne"*; approved the proposed design (*"Tee"*).

## Intent
The app works in a phone's browser: the wave study (area analysis) fully, the layout study viewable and usable by touch. A simple solution: no separate mobile app.

## Goals
- Narrow screens (below Tailwind `md`, 768 px): no horizontal overflow; panels full width, stacked; with the wave panel open, the panel first and the map under it (about half the screen high).
- Touch on the map: one finger pans (and taps act as clicks: select, pick the wave point, add drawing points, double-tap finishes), two fingers pinch-zoom.
- "Use my location" in the wave panel: the phone's position (Geolocation API) as the wave position.
- Reports on touch devices open in a tab of their own with a "Print / Save as PDF" button (no hidden frame, which iOS is reported to print wrongly).
- Desktop unchanged.

## Non-goals
- No new mobile-only views, no offline app, no gestures beyond pan, tap and pinch.

## Anti-goals
- Breaking mouse use; a claim that the iPhone print works without a real-device check.

## Approaches
- A (chosen): responsive classes on the existing panels + touch handlers mapped onto the existing mouse logic + report in a tab on touch devices. Small, keeps one code path.
- B: a wave-only mobile mode hiding the layout panels. Simpler but hides what works.
- C: a mobile UI with tabs and touch editing tools. Too big for "simple".

## Left to the builder
Exact breakpoints, the hint text for touch use, how a touch device is detected (`(pointer: coarse)`).
