import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Music,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { AudioTrack, UploadedClip, ViralTemplate } from '../types';

interface TemplateStepProps {
  templates: ViralTemplate[];
  audioTracks: AudioTrack[];
  clips: UploadedClip[];
  selectedTemplateId: string;
  selectedAudioId: string;
  audioMixMode: 'music_only' | 'duck_raw';
  onSelectTemplate: (template: ViralTemplate) => void;
  onSelectAudio: (audioId: string) => void;
  onAudioMixModeChange: (mode: 'music_only' | 'duck_raw') => void;
  onBack: () => void;
  onGenerate: () => void;
}

export function TemplateStep({
  templates,
  audioTracks,
  clips,
  selectedTemplateId,
  selectedAudioId,
  audioMixMode,
  onSelectTemplate,
  onSelectAudio,
  onAudioMixModeChange,
  onBack,
  onGenerate,
}: TemplateStepProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  const photoCount = clips.filter((c) => c.mediaType === 'photo').length;
  const mostlyPhotos = photoCount > clips.length / 2;

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const togglePlayTrack = (trackId: string) => {
    if (!audioRef.current) return;
    if (playingTrackId === trackId) {
      audioRef.current.pause();
      setPlayingTrackId(null);
      return;
    }
    audioRef.current.src = `/api/audio/${encodeURIComponent(trackId)}`;
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch(() => undefined);
    setPlayingTrackId(trackId);
  };

  return (
    <div className="space-y-4">
      <audio
        ref={audioRef}
        onEnded={() => setPlayingTrackId(null)}
        className="hidden"
      />

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Clips ({clips.length})
        </button>
        <span className="text-xs text-zinc-500">Tap 2 of 3 • Pick Style</span>
      </div>

      {/* 4 Viral CapCut-Style Templates */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {templates.map((tpl) => {
          const isSelected = tpl.id === selectedTemplateId;
          const isPhotoRecommended = mostlyPhotos && tpl.id === 'photo-flash-cut';

          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(tpl)}
              className={`text-left rounded-2xl border p-4 transition relative overflow-hidden ${
                isSelected
                  ? 'border-orange-400 bg-zinc-900 ring-2 ring-orange-500/30 shadow-lg shadow-orange-500/10'
                  : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
              }`}
            >
              <div
                className="absolute inset-x-0 top-0 h-1"
                style={{
                  background: `linear-gradient(90deg, ${tpl.accentColors[0]}, ${tpl.accentColors[1]})`,
                }}
              />

              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-zinc-950"
                      style={{ backgroundColor: tpl.accentColors[1] }}
                    >
                      {tpl.badge}
                    </span>
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                      {tpl.bpm} BPM
                    </span>
                    {isPhotoRecommended && (
                      <span className="rounded-full bg-pink-500/20 border border-pink-400/40 px-2 py-0.5 text-[10px] font-semibold text-pink-300">
                        Best for your photos
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-white leading-snug">
                    {tpl.name}
                  </h3>
                  <p className="text-xs font-medium text-orange-300">
                    {tpl.subtitle}
                  </p>
                </div>

                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition ${
                    isSelected
                      ? 'bg-orange-500 text-white'
                      : 'border border-zinc-700 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </div>
              </div>

              <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                {tpl.description}
              </p>

              {/* Visual pacing pipeline chips */}
              <div className="mt-3 flex flex-wrap gap-1">
                {tpl.previewSteps.map((step) => (
                  <span
                    key={step}
                    className="rounded-md bg-zinc-950/90 border border-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-300"
                  >
                    {step}
                  </span>
                ))}
              </div>

              <div className="mt-2.5 text-[11px] text-zinc-500">
                Ideal for: <span className="text-zinc-300">{tpl.idealFor}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Audio Sync & Wind Noise Ducking Controls */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <Music className="w-4 h-4 text-orange-400" />
            Beat-Matched Soundtrack
          </h3>

          <button
            type="button"
            onClick={() =>
              onAudioMixModeChange(
                audioMixMode === 'music_only' ? 'duck_raw' : 'music_only'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition"
          >
            {audioMixMode === 'music_only' ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-emerald-400" />
                Wind Noise Muted
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                Subtle Raw Audio (Ducked)
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {audioTracks.map((track) => {
            const active = track.id === selectedAudioId;
            const playing = playingTrackId === track.id;
            return (
              <div
                key={track.id}
                onClick={() => onSelectAudio(track.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 cursor-pointer transition ${
                  active
                    ? 'border-orange-500/80 bg-orange-500/10'
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-zinc-100 truncate">
                    {track.title}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {track.bpm} BPM • {track.mood}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={playing ? `Pause ${track.title}` : `Preview ${track.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlayTrack(track.id);
                  }}
                  className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 flex items-center justify-center shrink-0"
                >
                  {playing ? (
                    <Pause className="w-3.5 h-3.5 text-orange-400" />
                  ) : (
                    <Play className="w-3.5 h-3.5 ml-0.5" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <div className="sticky bottom-3 z-20 pt-1">
        <button
          type="button"
          onClick={() => {
            if (audioRef.current) {
              audioRef.current.pause();
              setPlayingTrackId(null);
            }
            onGenerate();
          }}
          className="w-full rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-amber-500 hover:brightness-110 text-white font-bold py-4 px-6 shadow-xl shadow-orange-500/25 flex items-center justify-center gap-2 transition active:scale-[0.99]"
        >
          <Wand2 className="w-5 h-5" />
          <span>Generate 9:16 Viral Reel</span>
          <Sparkles className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
