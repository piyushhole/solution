import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

const MOCK_TEMPLATES = {
  templates: [
    {
      id: 'beat-drop-adrenaline',
      name: 'Beat-Drop Adrenaline',
      subtitle: 'Velocity / Speed Ramp',
      badge: 'MOST VIRAL',
      bpm: 128,
      defaultAudioId: 'drop-128bpm',
      idealFor: 'Bungee, Zipline',
      description: 'Fast cuts and slow-mo.',
      pacingLabel: '0.9s cuts -> 0.55x Slow-Mo',
      accentColors: ['#FF4D2D', '#FFB800'],
      previewSteps: ['0.9s Cut', 'Slow-Mo'],
    },
    {
      id: 'photo-flash-cut',
      name: 'Photo-to-Reel Flash Cut',
      subtitle: 'Viral Photo Dump',
      badge: 'PHOTO FRIENDLY',
      bpm: 140,
      defaultAudioId: 'hyper-140bpm',
      idealFor: 'Photos',
      description: 'Rapid transitions.',
      pacingLabel: '0.55s Flash Cuts',
      accentColors: ['#EC4899', '#8B5CF6'],
      previewSteps: ['Flash', 'Ken Burns'],
    },
  ],
  audioTracks: [
    {
      id: 'drop-128bpm',
      title: 'Skyline Beat Drop',
      bpm: 128,
      mood: 'EDM Drop',
      durationSec: 24,
      defaultFor: 'beat-drop-adrenaline',
    },
    {
      id: 'hyper-140bpm',
      title: 'Flash Rush',
      bpm: 140,
      mood: 'Photo Bounce',
      durationSec: 20,
      defaultFor: 'photo-flash-cut',
    },
  ],
};

describe('ThrillCut App 3-step flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/health')) {
          return new Response(
            JSON.stringify({
              ok: true,
              ffmpeg: { available: true, ffmpegSource: 'bundled-static', installHint: 'brew install ffmpeg' },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/templates')) {
          return new Response(JSON.stringify(MOCK_TEMPLATES), { status: 200 });
        }
        if (url.includes('/api/upload')) {
          return new Response(
            JSON.stringify({
              sessionId: 'sess-123',
              clips: [
                {
                  id: 'clip-1',
                  filename: 'clip-1.mp4',
                  originalName: 'bungee.mp4',
                  mimetype: 'video/mp4',
                  size: 12000,
                  mediaType: 'video',
                  duration: 3.2,
                  width: 1280,
                  height: 720,
                  previewUrl: '/api/media/sess-123/clip-1.mp4',
                },
              ],
            }),
            { status: 201 }
          );
        }
        if (url.includes('/api/render')) {
          return new Response(
            JSON.stringify({
              jobId: 'job-999',
              status: 'queued',
              progress: 5,
              stage: 'Queued',
            }),
            { status: 202 }
          );
        }
        if (url.includes('/api/status/job-999')) {
          return new Response(
            JSON.stringify({
              jobId: 'job-999',
              status: 'completed',
              progress: 100,
              stage: 'Ready!',
              templateId: 'beat-drop-adrenaline',
              audioId: 'drop-128bpm',
              duration: 4.5,
              outputUrl: '/outputs/reel_job-999.mp4',
              downloadUrl: '/api/download/job-999',
              error: null,
            }),
            { status: 200 }
          );
        }
        return new Response('{}', { status: 404 });
      })
    );
  });

  it('completes Upload -> Pick Template -> Generate & Download flow', async () => {
    render(<App />);

    const nextBtn = screen.getByRole('button', { name: /Next: Pick Viral Template/i });
    expect((nextBtn as HTMLButtonElement).disabled).toBe(true);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new File(['abc'], 'bungee.mp4', { type: 'video/mp4' });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText(/Clip Sequence \(1\)/i)).toBeTruthy();
      expect((nextBtn as HTMLButtonElement).disabled).toBe(false);
    });

    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(screen.getByText('Beat-Drop Adrenaline')).toBeTruthy();
    });

    const generateBtn = screen.getByRole('button', { name: /Generate 9:16 Viral Reel/i });
    fireEvent.click(generateBtn);

    await waitFor(
      () => {
        expect(screen.getByRole('link', { name: /Download MP4/i })).toBeTruthy();
      },
      { timeout: 3000 }
    );
  });
});
