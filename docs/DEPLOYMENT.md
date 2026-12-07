# Deployment Guide

ClearSign is a static, local-first web application requiring **no backend servers, databases, or GPU cloud endpoints**. HTTPS is required in production so browsers allow `navigator.mediaDevices.getUserMedia()`.

## Option A: Deploy to Vercel (Recommended)
1. Push the `clearsign/` repository to GitHub/GitLab/Bitbucket.
2. Import the repository in Vercel; `vercel.json` automatically configures:
   * Build command: `cd frontend && npm ci && npm run build`
   * Output directory: `frontend/dist`
   * Strict security & COOP/COEP headers for WASM performance.

## Option B: Deploy to Netlify
1. Connect the repository in Netlify; `netlify.toml` automatically sets `base = "frontend"`, `command = "npm ci && npm run build"`, `publish = "dist"`, and security headers.

## Option C: Self-Hosted Static Hosting (Nginx / Caddy / Cloudflare Pages)
```bash
cd frontend
npm ci
npm run build
# Serve frontend/dist over HTTPS with COOP/COEP headers enabled
```

## Updating Deployed Model Weights After ASL Citizen Training
After running `ml/training/train.py --dataset-dir <processed_dir>`, copy (automatically synced by `train.py`) the updated artefacts in `frontend/public/models/` (`model_manifest.json`, `clearsign_tcn_v1.weights.json`, and optional `clearsign_tcn_v1.onnx`) and rebuild the frontend bundle.
