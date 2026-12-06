# ThrillCut — Instant 9:16 Adventure Reels MVP

Full-stack web app for adventure sports customers to upload raw GoPro/phone videos and photos, choose a viral CapCut-style template, and generate & download a ready-to-post `1080x1920` (9:16) MP4 reel.

## Prerequisites
- **Node.js** v18+
- **FFmpeg** (bundled static binaries via `ffmpeg-static` / `ffprobe-static` are included automatically, or install system FFmpeg on Mac via `brew install ffmpeg`)

## Run Locally (Dev Mode)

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

Open http://localhost:5173 in your browser.

## Single-Port Production Mode & Live ngrok URL
Build the frontend once so Express serves both the React app and the API from port `4000`:
```bash
cd adventure-reels/frontend && npm run build
cd ../backend && npm start
```
Then expose it over HTTPS immediately for testing on any phone:
```bash
ngrok http 4000
```

## Cloud Deployment (Render / Railway / Docker)
- **Render:** Connect this repository and deploy using `adventure-reels/render.yaml` (Docker runtime with FFmpeg pre-installed).
- **Railway:** Create a service with root directory `adventure-reels` (uses `Dockerfile` + `railway.json`).
- **Docker:**
  ```bash
  docker build -t thrillcut-reels ./adventure-reels
  docker run -p 4000:4000 thrillcut-reels
  ```

## Tests
```bash
cd adventure-reels/backend && npm test
cd adventure-reels/frontend && npm run typecheck && npm run build && npm test
```
