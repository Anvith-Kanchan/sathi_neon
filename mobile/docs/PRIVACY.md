# Mobile Privacy

## Processing

- Raw camera frames are processed locally and must never be uploaded.
- Hand and pose landmarks are inputs to local feature extraction and inference.
- Model weights/manifest are packaged from the repository's canonical model assets and validated locally.
- No remote inference API, hidden analytics or telemetry is part of the design.

## Model provenance

The current manifest identifies the model as `pipeline_verification_weights` and states `is_real_world_asl_trained: false`. The UI must disclose this. Sample replay validates pipeline plumbing only; it does not demonstrate ASL recognition quality.

## Permissions

- Camera: request only when the user explicitly starts translation; explain purpose first.
- Microphone: request only after user selects optional dictation.
- No background camera or microphone.
- Handle revocation, denial and OS interruptions and provide typed partner response regardless of microphone state.

## Speech recognition

Typed partner replies remain available without microphone access. Any dictation adapter must document whether audio is processed on-device or by an external OS/service provider. Do not claim offline dictation unless verified for the exact platform/engine.

## Transcript data

Keep transcript content in memory unless the user explicitly enables local persistence. Provide a clear-all path covering preferences and persisted conversation data. Do not log transcript contents, partner replies, frames or landmarks in production.

## Network

App installation/build systems may use network access; live signing and inference must not require a server. Offline claims require tests with network access disabled.
