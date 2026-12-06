import { MapPin, Sparkles, User } from 'lucide-react';
import type { ReelMetadata } from '../types';

const ACTIVITY_PRESETS = [
  'Bungee Jumping',
  'River Rafting',
  'Paragliding',
  'Ziplining',
  'Cliff Jumping',
  'Skydiving',
];

interface MetadataPanelProps {
  metadata: ReelMetadata;
  onChange: (next: ReelMetadata) => void;
}

export function MetadataPanel({ metadata, onChange }: MetadataPanelProps) {
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-orange-400" />
          Auto-Title &amp; Watermark Tags
        </h2>
        <span className="text-xs text-zinc-500">Optional</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ACTIVITY_PRESETS.map((preset) => {
          const active = metadata.activity === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange({ ...metadata, activity: preset })}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                active
                  ? 'bg-orange-500 text-white shadow-sm shadow-orange-500/30'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {preset}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <label className="relative block">
          <User className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={metadata.customerName}
            onChange={(e) => onChange({ ...metadata, customerName: e.target.value })}
            placeholder="Your Name (e.g., Aarav)"
            maxLength={32}
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
          />
        </label>

        <label className="relative block">
          <MapPin className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={metadata.location}
            onChange={(e) => onChange({ ...metadata, location: e.target.value })}
            placeholder="Location (e.g., Rishikesh)"
            maxLength={36}
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
          />
        </label>
      </div>
    </section>
  );
}
