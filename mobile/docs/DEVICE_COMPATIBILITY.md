# Device Compatibility and Validation

## Target matrix

| Platform | Target | Validation |
|---|---|---|
| Android | Lower/mid-range phone | Portrait, two hands, sustained session, battery/thermal |
| Android | Current flagship | Camera orientation, session lifecycle, responsiveness |
| Android | Emulator | Navigation, permission mocks, sample replay, CI build |
| iOS | Supported physical iPhone | Camera permission, two hands, interruption, voice |
| iOS | Simulator | UI, navigation, accessibility, deterministic fixture tests |
| Both | Small/large screens and tablets | Safe areas, rotations, split layouts, large text |

## Measurements required

Record exact device model, OS build, app commit SHA, lighting, resolution and run duration. Measure camera FPS, landmark processing latency, feature/inference latency, segment-to-candidate latency, memory, loading time, battery and thermal state.

## Current status

No physical device or simulator measurements are asserted by this document. Mark each platform/hardware item as not yet verified until an actual run is recorded.
