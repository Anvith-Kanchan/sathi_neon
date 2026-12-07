# Privacy, Security & Threat Model

## 1. Local-First Privacy Guarantees
1. **Zero Video Transmission:** ClearSign runs webcam capture (`getUserMedia`), MediaPipe hand/pose landmarking, temporal segmentation, feature extraction, and ClearSignTCN inference **100% inside browser memory**. No raw video, still frames, or landmark arrays are ever transmitted over the network.
2. **Explicit Camera Consent & Hardware Termination:** Camera access is never requested on initial page load. Clicking **Stop Camera** immediately stops every `MediaStreamTrack` (`track.stop()`), releasing the OS camera hardware indicator light.
3. **No Silent Audio Recording:** Microphone access is never requested unless the non-signing partner explicitly clicks **Dictate (Optional)** in the Partner Response panel, accompanied by a clear disclosure that browser `SpeechRecognition` may use the browser vendor's speech service. Typed partner replies remain 100% local.
4. **One-Click Local Data Erasure:** The **Privacy & Model** tab provides a **Clear All Local Data & Preferences** button that clears `localStorage`, `sessionStorage`, active transcripts, and any `clearsign*` IndexedDB stores.

## 2. Web Security Controls
* **Security Headers (`vercel.json` & `netlify.toml`):**
  * `X-Content-Type-Options: nosniff`
  * `X-Frame-Options: DENY`
  * `Referrer-Policy: no-referrer`
  * `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`
  * `Cross-Origin-Opener-Policy: same-origin` & `Cross-Origin-Embedder-Policy: credentialless` (enables WASM multi-threading safely).
* **No Secrets or API Keys:** ClearSign requires zero backend credentials or third-party inference keys.
* **React XSS Protection:** All transcripts, glosses, and partner replies are rendered via escaped JSX text nodes—no `dangerouslySetInnerHTML`.
