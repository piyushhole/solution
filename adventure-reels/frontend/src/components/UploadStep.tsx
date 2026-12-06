import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { ReelMetadata, UploadedClip } from '../types';
import { MetadataPanel } from './MetadataPanel';

interface UploadStepProps {
  clips: UploadedClip[];
  isUploading: boolean;
  uploadError: string | null;
  metadata: ReelMetadata;
  onMetadataChange: (next: ReelMetadata) => void;
  onFilesSelected: (files: File[]) => void;
  onReorderClips: (next: UploadedClip[]) => void;
  onRemoveClip: (id: string) => void;
  onContinue: () => void;
}

export function UploadStep({
  clips,
  isUploading,
  uploadError,
  metadata,
  onMetadataChange,
  onFilesSelected,
  onReorderClips,
  onRemoveClip,
  onContinue,
}: UploadStepProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      onFilesSelected(dropped);
    }
  };

  const moveClip = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= clips.length) return;
    const copy = [...clips];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onReorderClips(copy);
  };

  const handleClipDragOver = (e: React.DragEvent<HTMLDivElement>, targetIdx: number) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === targetIdx) return;
    const copy = [...clips];
    const [moved] = copy.splice(dragIndex, 1);
    copy.splice(targetIdx, 0, moved);
    setDragIndex(targetIdx);
    onReorderClips(copy);
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          if (picked.length > 0) onFilesSelected(picked);
          e.target.value = '';
        }}
      />

      {/* Mobile-first Dropzone / Camera Roll Trigger */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={handleDropFiles}
        onClick={() => !isUploading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            inputRef.current?.click();
          }
        }}
        className={`relative rounded-3xl border-2 border-dashed p-6 sm:p-8 text-center transition cursor-pointer ${
          isDraggingOver
            ? 'border-orange-400 bg-orange-500/10'
            : 'border-zinc-700 bg-zinc-900/60 hover:border-zinc-500 hover:bg-zinc-900'
        }`}
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/25 mb-3">
          {isUploading ? (
            <Loader2 className="w-7 h-7 text-white animate-spin" />
          ) : (
            <UploadCloud className="w-7 h-7 text-white" />
          )}
        </div>
        <h2 className="text-lg font-bold text-white">
          {isUploading
            ? 'Analyzing your GoPro & phone clips...'
            : clips.length === 0
              ? 'Drop GoPro Videos & Photos Here'
              : 'Tap to Add More Clips'}
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-1">
          Supports MP4, MOV, JPG, PNG • Auto-crops landscape footage to 9:16
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-200">
          <Plus className="w-4 h-4 text-orange-400" />
          Choose from Phone / Camera Roll
        </div>
      </div>

      {uploadError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {uploadError}
        </div>
      )}

      {/* Uploaded Sequence Preview & Reorder Grid */}
      {clips.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold text-zinc-200">
              Clip Sequence ({clips.length})
            </h3>
            <span className="text-xs text-zinc-400">
              Drag or tap arrows to reorder
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {clips.map((clip, idx) => {
              const isLandscape = clip.width > clip.height;
              return (
                <div
                  key={clip.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => handleClipDragOver(e, idx)}
                  onDragEnd={() => setDragIndex(null)}
                  className="group relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900 shadow-md"
                >
                  <div className="aspect-[9/12] bg-zinc-950 relative overflow-hidden">
                    {clip.mediaType === 'video' ? (
                      <video
                        src={clip.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={clip.previewUrl}
                        alt={clip.originalName}
                        className="w-full h-full object-cover"
                      />
                    )}

                    {/* Top badges */}
                    <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/75 backdrop-blur px-2 py-0.5 text-[11px] font-bold text-white">
                        #{idx + 1}
                        {clip.mediaType === 'video' ? (
                          <Film className="w-3 h-3 text-orange-400" />
                        ) : (
                          <ImageIcon className="w-3 h-3 text-sky-400" />
                        )}
                      </span>

                      <button
                        type="button"
                        aria-label={`Remove ${clip.originalName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveClip(clip.id);
                        }}
                        className="w-7 h-7 rounded-full bg-black/75 hover:bg-red-600 text-zinc-200 hover:text-white flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Bottom metadata */}
                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-2 pt-6">
                      <div className="flex items-center justify-between text-[11px] text-zinc-200 font-medium">
                        <span>
                          {clip.mediaType === 'video'
                            ? `${clip.duration.toFixed(1)}s`
                            : 'Photo'}
                        </span>
                        {isLandscape && (
                          <span className="rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.2 text-[10px] text-amber-200">
                            Auto 9:16
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Mobile-friendly reorder controls */}
                  <div className="flex items-center justify-between px-2 py-1.5 bg-zinc-900 border-t border-zinc-800">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveClip(idx, -1)}
                      aria-label="Move clip earlier"
                      className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-800 disabled:opacity-25 disabled:pointer-events-none"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[11px] text-zinc-400 truncate max-w-[90px]">
                      {clip.originalName}
                    </span>
                    <button
                      type="button"
                      disabled={idx === clips.length - 1}
                      onClick={() => moveClip(idx, 1)}
                      aria-label="Move clip later"
                      className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-800 disabled:opacity-25 disabled:pointer-events-none"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <MetadataPanel metadata={metadata} onChange={onMetadataChange} />

      <div className="sticky bottom-3 z-20 pt-1">
        <button
          type="button"
          disabled={clips.length === 0 || isUploading}
          onClick={onContinue}
          className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 disabled:from-zinc-800 disabled:to-zinc-800 disabled:text-zinc-500 text-white font-bold py-4 px-6 shadow-xl shadow-orange-500/20 flex items-center justify-center gap-2 transition active:scale-[0.99]"
        >
          <span>Next: Pick Viral Template</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
