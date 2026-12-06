export const AUDIO_TRACKS = [
  {
    id: 'drop-128bpm',
    title: 'Skyline Beat Drop',
    bpm: 128,
    mood: 'High-Energy EDM Drop',
    durationSec: 24,
    filename: 'drop-128bpm.wav',
    defaultFor: 'beat-drop-adrenaline',
  },
  {
    id: 'chill-96bpm',
    title: 'Golden Horizon',
    bpm: 96,
    mood: 'Warm Aesthetic Synth',
    durationSec: 28,
    filename: 'chill-96bpm.wav',
    defaultFor: 'cinematic-travel',
  },
  {
    id: 'hyper-140bpm',
    title: 'Flash Rush',
    bpm: 140,
    mood: 'Fast Photo Dump Bounce',
    durationSec: 20,
    filename: 'hyper-140bpm.wav',
    defaultFor: 'photo-flash-cut',
  },
  {
    id: 'story-120bpm',
    title: '3 Seconds To Jump',
    bpm: 120,
    mood: 'Tense Buildup → Drop',
    durationSec: 24,
    filename: 'story-120bpm.wav',
    defaultFor: 'before-after-hook',
  },
];

export const TEMPLATES = [
  {
    id: 'beat-drop-adrenaline',
    name: 'Beat-Drop Adrenaline',
    subtitle: 'Velocity / Speed Ramp',
    badge: 'MOST VIRAL',
    bpm: 128,
    defaultAudioId: 'drop-128bpm',
    idealFor: 'Bungee, Zipline, Cliff Jump',
    description:
      'Snappy 0.9s beat-synced cuts, dramatic 0.55x slow-mo peak moment, punchy high-contrast LUT, and bold kinetic intro title.',
    pacingLabel: '0.9s cuts → 0.55x Slow-Mo',
    transitionType: 'none',
    transitionDuration: 0,
    baseClipDuration: 1.0,
    slowMoHighlight: true,
    kenBurns: 'punch',
    colorFilter: 'eq=contrast=1.18:saturation=1.28:brightness=0.02,unsharp=5:5:0.8:5:5:0.0',
    accentColors: ['#FF4D2D', '#FFB800'],
    previewSteps: ['0.9s Snappy Cut', 'Beat Drop', '0.55x Slow-Mo', 'Outro Stamp'],
  },
  {
    id: 'cinematic-travel',
    name: 'Cinematic Travel Reel',
    subtitle: 'Aesthetic Vlog',
    badge: 'SCENIC',
    bpm: 96,
    defaultAudioId: 'chill-96bpm',
    idealFor: 'Paragliding, Trekking, Rafting Views',
    description:
      'Smooth cross-dissolves, warm teal-and-orange film grade, clean Location + Date typography, and steady rhythmic pacing.',
    pacingLabel: '2.6s clips + 0.5s Cross-Dissolve',
    transitionType: 'fade',
    transitionDuration: 0.45,
    baseClipDuration: 2.6,
    slowMoHighlight: false,
    kenBurns: 'gentle',
    colorFilter:
      'colorbalance=rs=0.07:gs=0.01:bs=-0.09:rm=0.04:bm=-0.05:rh=0.05:bh=-0.07,eq=contrast=1.08:saturation=1.14',
    accentColors: ['#0EA5E9', '#F97316'],
    previewSteps: ['Warm Grade', '0.5s Dissolve', 'Location Pin', 'Steady Flow'],
  },
  {
    id: 'photo-flash-cut',
    name: 'Photo-to-Reel Flash Cut',
    subtitle: 'Viral Photo Dump',
    badge: 'PHOTO FRIENDLY',
    bpm: 140,
    defaultAudioId: 'hyper-140bpm',
    idealFor: 'Photos & Mixed GoPro Stills',
    description:
      'Rapid 0.55s transitions with smooth Ken Burns zoom-in motion and bright flash cuts built for instant photo dumps.',
    pacingLabel: '0.55s Flash Cuts + Ken Burns',
    transitionType: 'fadewhite',
    transitionDuration: 0.14,
    baseClipDuration: 0.65,
    slowMoHighlight: false,
    kenBurns: 'zoom-in',
    colorFilter: 'eq=contrast=1.14:saturation=1.22:gamma=1.03',
    accentColors: ['#EC4899', '#8B5CF6'],
    previewSteps: ['0.55s Flash', 'Ken Burns Zoom', 'Beat Sync', 'Rapid Dump'],
  },
  {
    id: 'before-after-hook',
    name: 'Before vs. After / Fear to Glory',
    subtitle: 'Story Hook',
    badge: 'HIGH RETENTION',
    bpm: 120,
    defaultAudioId: 'story-120bpm',
    idealFor: 'First-Time Jumpers & Reactions',
    description:
      'Split-pacing story arc: calm 2.4s buildup ("3 seconds before...") followed by a hard flash cut into the adrenaline drop.',
    pacingLabel: '2.4s Calm Hook → Hard Action Drop',
    transitionType: 'fadewhite',
    transitionDuration: 0.18,
    baseClipDuration: 1.25,
    hookClipDuration: 2.4,
    slowMoHighlight: false,
    kenBurns: 'punch',
    colorFilter: 'eq=contrast=1.16:saturation=1.25',
    hookColorFilter: 'eq=contrast=1.02:saturation=0.82:brightness=-0.03',
    accentColors: ['#10B981', '#EF4444'],
    previewSteps: ['Calm Hook Text', 'Suspense Build', 'Hard Flash Cut', 'Glory Drop'],
  },
];

export function getTemplateById(templateId) {
  return TEMPLATES.find((t) => t.id === templateId) || null;
}

export function getAudioTrackById(audioId) {
  return AUDIO_TRACKS.find((a) => a.id === audioId) || null;
}
