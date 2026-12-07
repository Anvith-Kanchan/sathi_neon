# Mobile Testing Strategy

## Local commands

From repository root:
```bash
npm --prefix mobile ci
npm --prefix mobile run typecheck
npm --prefix mobile test
npm --prefix mobile run lint
```

Native builds:
- Android: `cd mobile && npx expo run:android`
- iOS (macOS with Xcode): `cd mobile && npx expo run:ios`

## Automated suites

1. Core unit tests: 174-D feature shape, 48-frame sequence, left/right mapping, missing hands, stale pose, segmentation, inference tensor validation, 20-class ordering, uncertainty/abstention, transcript edits/undo and manual fingerspelling.
2. Adapter unit tests: permission state transitions, session invalidation, camera switch reset, lifecycle stop, wake-lock cleanup, haptics preference, speech cancellation, share payload and storage deletion.
3. Component tests: translator, camera state controls, candidate confirmation/abstention, transcript, partner input, vocabulary, practice, privacy/model warning, partner display, accessible labels and dynamic text.
4. Native tests: permission denial/revoke, native frame conversion, MediaPipe init/dispose, two hand results, pose anchors and lifecycle cleanup. Use deterministic fixtures on hosted CI when camera hardware is unavailable.
5. E2E: onboarding, sample pipeline, uncertainty/no transcript, confirmation, edit/delete/undo/clear/share, TTS and stop, typed partner response, optional dictation, background/foreground and navigation.

## Parity

Run the same deterministic landmark fixtures through the Python canonical feature implementation, the existing web TS extractor, and mobile core. Assert shape `48 × 174`, schema hash and class order; use a tolerance derived from the existing parity contract (manifest reports 1e-4 for model-export parity; feature parity must be independently established). Compare logits/ranking under equivalent input and runtime.

## CI truthfulness

GitHub hosted simulators cannot establish physical camera performance. CI should mark mocked native integration distinctly. Physical validation must record device model, OS, build SHA, test conditions, FPS, landmark latency, inference latency, RAM, battery/thermal and errors.
