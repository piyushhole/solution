import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import type { RenderStatus } from '../types';

interface RenderStepProps {
  job: RenderStatus | null;
  activity: string;
  onTryAnotherTemplate: () => void;
  onStartOver: () => void;
  onRetry: () => void;
}

export function RenderStep({
  job,
  activity,
  onTryAnotherTemplate,
  onStartOver,
  onRetry,
}: RenderStepProps) {
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const isWorking = !job || job.status === 'queued' || job.status === 'processing';
  const isFailed = job?.status === 'failed';
  const isCompleted = job?.status === 'completed' && Boolean(job.outputUrl);

  const handleShare = async () => {
    if (!job?.outputUrl || sharing) return;
    setSharing(true);
    setShareNote(null);

    try {
      const shareText = `Just finished ${activity || 'an epic adventure'}! Edited automatically with ThrillCut.`;
      if (navigator.share) {
        try {
          const res = await fetch(job.outputUrl);
          const blob = await res.blob();
          const file = new File([blob], 'adventure-reel-9x16.mp4', {
            type: 'video/mp4',
          });

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${activity || 'Adventure'} Reel`,
              text: shareText,
              files: [file],
            });
            setShareNote('Shared reel!');
            return;
          }
        } catch {
          // Fall back to URL share if file sharing isn't supported
        }

        await navigator.share({
          title: `${activity || 'Adventure'} Reel`,
          text: shareText,
          url: window.location.origin + job.outputUrl,
        });
        setShareNote('Shared!');
        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.origin + job.outputUrl);
        setShareNote('Reel link copied to clipboard!');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setShareNote('Download MP4 to post directly to Reels / Shorts.');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="space-y-5">
      {isWorking && (
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-8 text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-orange-400 animate-spin" />
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white">
              Crafting Your 9:16 Viral Reel...
            </h2>
            <p className="text-sm text-zinc-400">
              {job?.stage || 'Preparing FFmpeg render pipeline...'}
            </p>
          </div>

          <div className="max-w-sm mx-auto space-y-2">
            <div className="h-3 w-full rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-500 via-rose-500 to-amber-400 transition-all duration-300"
                style={{ width: `${Math.max(6, job?.progress || 8)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-zinc-400 font-medium">
              <span>1080×1920 H.264 + AAC</span>
              <span>{job?.progress || 8}%</span>
            </div>
          </div>
        </div>
      )}

      {isFailed && (
        <div className="rounded-3xl border border-red-500/40 bg-red-500/10 p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-red-400 mx-auto" />
          <div>
            <h2 className="text-lg font-bold text-white">Render Failed</h2>
            <p className="text-sm text-red-200 mt-1 break-words">
              {job?.error || 'Something went wrong while encoding your reel.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="rounded-xl bg-orange-500 hover:bg-orange-400 px-5 py-2.5 text-sm font-bold text-white"
            >
              Retry Render
            </button>
            <button
              type="button"
              onClick={onTryAnotherTemplate}
              className="rounded-xl bg-zinc-800 hover:bg-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-200"
            >
              Switch Template
            </button>
          </div>
        </div>
      )}

      {isCompleted && job?.outputUrl && (
        <div className="space-y-4">
          <div className="flex items-center justify-center gap-2 text-emerald-400 text-sm font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Ready for Instagram Reels &amp; YouTube Shorts (
              {job.duration ? `${job.duration.toFixed(1)}s` : '9:16'} • 1080×1920)
            </span>
          </div>

          {/* 9:16 Phone Preview Frame */}
          <div className="mx-auto w-full max-w-[300px] rounded-[2rem] border-4 border-zinc-800 bg-black p-1.5 shadow-2xl shadow-orange-500/10">
            <div className="aspect-[9/16] w-full rounded-[1.55rem] overflow-hidden bg-zinc-950">
              <video
                key={job.outputUrl}
                src={job.outputUrl}
                controls
                autoPlay
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Primary Action Buttons: Download + Share */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
            <a
              href={job.downloadUrl || job.outputUrl}
              download
              className="rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-white font-bold py-3.5 px-5 shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 transition"
            >
              <Download className="w-5 h-5" />
              <span>Download MP4</span>
            </a>

            <button
              type="button"
              onClick={handleShare}
              disabled={sharing}
              className="rounded-2xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white font-bold py-3.5 px-5 flex items-center justify-center gap-2 transition"
            >
              <Share2 className="w-5 h-5 text-orange-400" />
              <span>{sharing ? 'Preparing...' : 'Share Reel'}</span>
            </button>
          </div>

          {shareNote && (
            <p className="text-center text-xs text-emerald-300 font-medium">
              {shareNote}
            </p>
          )}

          {/* Secondary Quick Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onTryAnotherTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-200 transition"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-orange-400" />
              Try Another Template
            </button>

            <button
              type="button"
              onClick={onStartOver}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <Film className="w-3.5 h-3.5" />
              New Adventure Clips
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
