# Mobile Security

- No API keys or credentials are required for local recognition.
- Do not persist raw frames, camera buffers or audio recordings.
- Validate manifest schema, dimensions, class order, feature schema and model asset SHA-256 before loading.
- Treat malformed/corrupt model assets as fatal model-load errors; never fall back to fake predictions.
- Keep native frame buffers short-lived and release them on stop, background, interruption and unmount.
- Prevent stale asynchronous inference results from mutating a newer session.
- Use platform-protected app storage for any persisted transcript/preferences; provide deletion.
- Redact personal content from release logs and crash breadcrumbs.
- Request the least platform permissions necessary.
- Dictation privacy is adapter-specific and must be disclosed.
- Keep dependency versions pinned in the lockfile; review native package licences and maintenance status before use.
