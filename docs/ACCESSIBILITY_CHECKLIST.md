# WCAG 2.2 AA Accessibility Checklist

ClearSign is designed as an assistive communication workspace first, adhering to WCAG 2.2 Level AA criteria:

- [x] **Color Contrast (>= 4.5:1 text, >= 3:1 UI controls):** Warm neutral surface (`#F7F6F2` / `#FFFFFF`) with deep charcoal ink (`#1A1D21`, contrast > 14:1) and deep teal primary accent (`#0F5C5C`, contrast > 7.5:1 on white).
- [x] **Persistent High-Contrast Theme:** One-click header toggle (`data-contrast="high"`) switches to pure `#000000` canvas, `#FFFFFF` text, and `#FFE600` focus/action highlights, saved in `localStorage`.
- [x] **Full Keyboard Navigation:** Skip-to-main-content link (`.skip-link`), logical tab order across header tabs, camera controls, candidate confirmation, transcript chips, and partner reply box; visible `3px` `:focus-visible` outline rings.
- [x] **Accessible Touch Targets:** Primary buttons, tabs, inputs, and selects enforce `min-height: 44px`.
- [x] **Reduced Motion Support:** `@media (prefers-reduced-motion: reduce)` suppresses unnecessary animations and transitions.
- [x] **Screen Reader & Live Regions:** `aria-live="polite"` on sign candidates, confirmed readable output, fingerspelling buffer, and partner replies; `role="alert"` on camera permission errors; `role="dialog" aria-modal="true"` on Full-Screen Partner Display.
- [x] **Non-Color-Only Status Signaling:** Camera status, hand visibility (`L / R`), and confidence states always combine explicit text labels with visual badges.
- [x] **Color-Blind Safe Hand Landmarks:** Left hand (`#19A0A0` teal + `L` label) and right hand (`#E89B2D` amber + `R` label) are distinguishable by both hue/luminance and text markers.
