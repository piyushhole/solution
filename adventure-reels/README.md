# ThrillCut — Instant 9:16 Adventure Reels MVP

Full-stack web app for adventure sports customers to upload raw GoPro/phone videos and photos, choose a viral CapCut-style template, and generate & download a ready-to-post `1080x1920` (9:16) MP4 reel.

## Prerequisites
- **Node.js** v18+
- **FFmpeg** (optional system install — bundled static binaries via `ffmpeg-static` / `ffprobe-static` are included automatically, or install system FFmpeg on Mac via `brew install ffmpeg`)

## Run Locally

Terminal 1 (Backend API on port `4000`):
```bash
cd adventure-reels/backend
npm install
npm start
```

Terminal 2 (Frontend Vite dev server on port `5173`):
```bash
cd adventure-reels/frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser (or via your Mac's LAN IP on your phone).

## Tests
```bash
cd adventure-reels/backend && npm test
cd adventure-reels/frontend && npm run typecheck && npm run build && npm test
```
