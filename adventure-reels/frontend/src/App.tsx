import { useEffect, useRef, useState } from 'react';
import { Flame, Video } from 'lucide-react';
import {
  clearSession,
  fetchHealth,
  fetchRenderStatus,
  fetchTemplates,
  startRender,
  uploadClips,
} from './api';
import { RenderStep } from './components/RenderStep';
import { TemplateStep } from './components/TemplateStep';
import { UploadStep } from './components/UploadStep';
import type {
  AudioTrack,
  ReelMetadata,
  RenderStatus,
  UploadedClip,
  ViralTemplate,
} from './types';

type Step = 1 | 2 | 3;

export function App() {
  const [step, setStep] = useState<Step>(1);
  const [ffmpegMissingHint, setFfmpegMissingHint] = useState<string | null>(null);
  const [templates, setTemplates] = useState<ViralTemplate[]>([]);
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [clips, setClips] = useState<UploadedClip[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [metadata, setMetadata] = useState<ReelMetadata>({
    activity: 'Bungee Jumping',
    customerName: '',
    location: 'Rishikesh',
    brandName: 'APEX ADVENTURES',
  });

  const [selectedTemplateId, setSelectedTemplateId] = useState('beat-drop-adrenaline');
  const [selectedAudioId, setSelectedAudioId] = useState('drop-128bpm');
  const [audioMixMode, setAudioMixMode] = useState<'music_only' | 'duck_raw'>('music_only');

  const [renderJob, setRenderJob] = useState<RenderStatus | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    fetchHealth()
      .then((health) => {
        if (!health.ffmpeg.available) {
          setFfmpegMissingHint(health.ffmpeg.installHint);
        }
      })
      .catch(() => undefined);

    fetchTemplates()
      .then((data) => {
        setTemplates(data.templates);
        setAudioTracks(data.audioTracks);
        if (data.templates.length > 0) {
          setSelectedTemplateId(data.templates[0].id);
          setSelectedAudioId(data.templates[0].defaultAudioId);
        }
      })
      .catch((err) => {
        setUploadError(err.message);
      });

    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const handleFilesSelected = async (files: File[]) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const res = await uploadClips(files, sessionId);
      setSessionId(res.sessionId);
      setClips((prev) => [...prev, ...res.clips]);
    } catch (err) {
      setUploadError((err as Error).message || 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectTemplate = (tpl: ViralTemplate) => {
    setSelectedTemplateId(tpl.id);
    setSelectedAudioId(tpl.defaultAudioId);
  };

  const handleGenerate = async () => {
    if (!sessionId || clips.length === 0) return;
    stopPolling();
    setStep(3);
    setRenderJob({
      jobId: '',
      status: 'queued',
      progress: 5,
      stage: 'Submitting render job...',
      templateId: selectedTemplateId,
      audioId: selectedAudioId,
      duration: null,
      outputUrl: null,
      downloadUrl: null,
      error: null,
    });

    try {
      const created = await startRender({
        sessionId,
        clipIds: clips.map((c) => c.id),
        templateId: selectedTemplateId,
        audioId: selectedAudioId,
        audioMixMode,
        metadata,
      });

      setRenderJob((prev) =>
        prev
          ? {
              ...prev,
              jobId: created.jobId,
              status: 'processing',
              progress: created.progress,
              stage: created.stage,
            }
          : null
      );

      pollTimerRef.current = window.setInterval(async () => {
        try {
          const latest = await fetchRenderStatus(created.jobId);
          setRenderJob(latest);
          if (latest.status === 'completed' || latest.status === 'failed') {
            stopPolling();
          }
        } catch (pollErr) {
          stopPolling();
          setRenderJob((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'failed',
                  error: (pollErr as Error).message,
                }
              : null
          );
        }
      }, 600);
    } catch (err) {
      setRenderJob({
        jobId: '',
        status: 'failed',
        progress: 0,
        stage: 'Render failed',
        templateId: selectedTemplateId,
        audioId: selectedAudioId,
        duration: null,
        outputUrl: null,
        downloadUrl: null,
        error: (err as Error).message,
      });
    }
  };

  const handleStartOver = async () => {
    stopPolling();
    if (sessionId) {
      await clearSession(sessionId);
    }
    setSessionId(null);
    setClips([]);
    setRenderJob(null);
    setUploadError(null);
    setStep(1);
  };

  const stepLabels: { num: Step; label: string }[] = [
    { num: 1, label: 'Upload' },
    { num: 2, label: 'Template' },
    { num: 3, label: 'Get Reel' },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 flex items-center justify-center shadow-md shadow-orange-500/20">
              <Flame className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white leading-none">
                ThrillCut
              </h1>
              <p className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-1">
                <Video className="w-3 h-3 text-orange-400" />
                Instant 9:16 Adventure Reels
              </p>
            </div>
          </div>

          <nav aria-label="Progress" className="flex items-center gap-1.5">
            {stepLabels.map((item) => {
              const active = step === item.num;
              const done = step > item.num;
              return (
                <div
                  key={item.num}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                    active
                      ? 'bg-orange-500 text-white'
                      : done
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
                  }`}
                >
                  {item.num}. {item.label}
                </div>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-5 pb-16 space-y-4">
        {ffmpegMissingHint && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            FFmpeg was not detected on the backend. Run{' '}
            <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono">
              {ffmpegMissingHint}
            </code>{' '}
            and restart the backend server.
          </div>
        )}

        {step === 1 && (
          <UploadStep
            clips={clips}
            isUploading={isUploading}
            uploadError={uploadError}
            metadata={metadata}
            onMetadataChange={setMetadata}
            onFilesSelected={handleFilesSelected}
            onReorderClips={setClips}
            onRemoveClip={(id) =>
              setClips((prev) => prev.filter((clip) => clip.id !== id))
            }
            onContinue={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <TemplateStep
            templates={templates}
            audioTracks={audioTracks}
            clips={clips}
            selectedTemplateId={selectedTemplateId}
            selectedAudioId={selectedAudioId}
            audioMixMode={audioMixMode}
            onSelectTemplate={handleSelectTemplate}
            onSelectAudio={setSelectedAudioId}
            onAudioMixModeChange={setAudioMixMode}
            onBack={() => setStep(1)}
            onGenerate={handleGenerate}
          />
        )}

        {step === 3 && (
          <RenderStep
            job={renderJob}
            activity={metadata.activity}
            onTryAnotherTemplate={() => {
              stopPolling();
              setStep(2);
            }}
            onStartOver={handleStartOver}
            onRetry={handleGenerate}
          />
        )}
      </main>
    </div>
  );
}

export default App;
