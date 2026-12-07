# ClearSign Product Specification (v1.0)

## 1. Product Purpose & Scope
ClearSign is a **local-first assistive communication tool** designed to bridge brief, everyday interactions between ASL signers and non-signing communication partners using a standard laptop or mobile browser.

### Explicit v1.0 Scope
* **Supported Recognition Mode:** 20 isolated ASL lexical signs (`HELLO`, `THANKYOU`, `PLEASE`, `YES`, `NO`, `HELP`, `WATER`, `FOOD`, `DOCTOR`, `BATHROOM`, `HOME`, `STOP`, `NEED`, `WANT`, `GOOD`, `SORRY`, `WAIT`, `MORE`, `PAIN`, `UNDERSTAND`).
* **Separated Fingerspelling Mode:** Independent A–Z word-building buffer with hold stability, repeat suppression, and manual quick-letter pad for proper nouns and out-of-vocabulary terms.
* **Two-Way Communication:** Editable confirmed gloss transcript + constrained rule-based readable phrase view + browser TTS + full-screen high-visibility partner display + partner typed/dictated reply feed.
* **Guided Practice Mode:** Vocabulary catalog with anatomical signing cues and transparent top-3 model feedback.

### Explicit Non-Goals (Ethical Boundaries)
* Not a certified ASL interpreter replacement for medical, legal, emergency, or high-stakes settings.
* Not a continuous ASL-to-English grammatical translator (does not model non-manual facial grammar, classifiers, or spatial syntax).
* Never auto-speaks unconfirmed model output.

## 2. Core User Flows
1. **Explicit Camera Start & Local Tracking:** Camera starts **OFF** by default. User clicks **Start Camera** (or runs a no-webcam **Sample Replay** fixture). MediaPipe HandLandmarker (2 hands) + PoseLandmarker Lite track landmarks locally with live FPS and tracking-quality telemetry.
2. **Sign Segmentation & Confirmation:** Temporal FSM captures onset/offset window, runs 174-D feature extraction + ClearSignTCN inference, applies temperature-calibrated uncertainty gating, and presents Top-3 candidates. User clicks **Confirm & Add**, **Use** on an alternate candidate, **Add Correction**, or **Try Again**.
3. **Transcript Editing & Speech Output:** Confirmed gloss tokens appear as editable chips. User can delete any chip, Undo, Clear, toggle constrained rule-based phrase rendering, copy/export `.txt`, speak aloud with adjustable voice and speed, or open **Full-Screen Display**.
4. **Partner Reply Loop:** Non-signing partner types a 100% local reply (or optionally uses browser speech dictation with an explicit privacy disclosure) which displays in large, high-contrast typography for the signer.
