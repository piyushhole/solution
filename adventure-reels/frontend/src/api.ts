import type {
  AudioTrack,
  HealthResponse,
  ReelMetadata,
  RenderStatus,
  UploadedClip,
  ViralTemplate,
} from './types';

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Backend server is unreachable');
  return res.json();
}

export async function fetchTemplates(): Promise<{
  templates: ViralTemplate[];
  audioTracks: AudioTrack[];
}> {
  const res = await fetch('/api/templates');
  if (!res.ok) throw new Error('Failed to load viral templates');
  return res.json();
}

export async function uploadClips(
  files: File[],
  sessionId?: string | null
): Promise<{ sessionId: string; clips: UploadedClip[] }> {
  const form = new FormData();
  for (const file of files) {
    form.append('files', file);
  }
  const headers: Record<string, string> = {};
  if (sessionId) {
    headers['x-session-id'] = sessionId;
  }

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to upload media');
  }
  return data;
}

export async function startRender(payload: {
  sessionId: string;
  clipIds: string[];
  templateId: string;
  audioId: string;
  audioMixMode: 'music_only' | 'duck_raw';
  metadata: ReelMetadata;
}): Promise<{ jobId: string; status: string; progress: number; stage: string }> {
  const res = await fetch('/api/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to start render');
  }
  return data;
}

export async function fetchRenderStatus(jobId: string): Promise<RenderStatus> {
  const res = await fetch(`/api/status/${encodeURIComponent(jobId)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to fetch render status');
  }
  return data;
}

export async function clearSession(sessionId: string): Promise<void> {
  await fetch(`/api/session/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  }).catch(() => undefined);
}
