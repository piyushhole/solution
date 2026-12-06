export interface UploadedClip {
  id: string;
  filename: string;
  originalName: string;
  mimetype: string;
  size: number;
  mediaType: 'photo' | 'video';
  duration: number;
  width: number;
  height: number;
  previewUrl: string;
}

export interface ViralTemplate {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  bpm: number;
  defaultAudioId: string;
  idealFor: string;
  description: string;
  pacingLabel: string;
  accentColors: [string, string];
  previewSteps: string[];
}

export interface AudioTrack {
  id: string;
  title: string;
  bpm: number;
  mood: string;
  durationSec: number;
  defaultFor: string;
}

export interface ReelMetadata {
  activity: string;
  customerName: string;
  location: string;
  brandName: string;
}

export interface RenderStatus {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  stage: string;
  templateId: string;
  audioId: string;
  duration: number | null;
  outputUrl: string | null;
  downloadUrl: string | null;
  error: string | null;
}

export interface HealthResponse {
  ok: boolean;
  ffmpeg: {
    available: boolean;
    ffmpegSource: string;
    installHint: string;
  };
}
