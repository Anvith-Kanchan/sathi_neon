# Device Compatibility and Validation

## Automated build coverage

The branch-specific workflow builds:
- Android debug APK on Ubuntu with JDK 17 / Android API 37
- iOS Simulator app on macOS with Xcode 26
- Android emulator Maestro flows for onboarding, sample replay, confirmation/candidate handling, typed partner display, settings, vocabulary, practice and privacy navigation

These jobs verify that native code compiles and UI automation works with simulator/emulator inputs. They do not certify physical camera quality, actual signer recognition or battery/thermal behaviour.

## Physical device matrix (not yet executed)

| Platform | Target | Required manual checks |
|---|---|---|
| Android | Lower/mid-range phone | sustained two-hand capture, low light, thermal/battery, camera interruptions |
| Android | Current flagship | front/rear mapping, orientation, camera switching, real sign frame quality |
| Android | Physical device with offline English pack | just-in-time on-device dictation permission and fallback |
| iOS | Supported physical iPhone | front-camera mirroring/handedness, orientation, Metal/CPU fallback, interruption, VoiceOver |
| Both | Small/large phones and tablets | safe areas, rotation, large text, TalkBack/VoiceOver, minimum touch sizes |

## Measurements to record

For every actual physical run record exact device model, OS build, app commit SHA, lighting, camera position/resolution, run duration and whether both hands were visible. Measure:
- camera FPS and frame drop rate
- hand and pose landmark latency
- feature extraction / TCN inference / segment-to-candidate latency
- RAM and model load time
- battery consumption over a sustained session
- thermal state and temperature/power warnings
- handedness and landmark stability across camera switches/rotation

## Current status

No physical device or simulator measurement is claimed by this document until a workflow run or hands-on session produces evidence. Thermal-state-aware throttling is not implemented; low-power sampling currently reacts to explicit settings and a battery level threshold only.
