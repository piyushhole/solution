import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderSvgToPng(svgContent, outPath) {
  const resvg = new Resvg(svgContent, {
    fitTo: { mode: 'width', value: 1080 },
    font: {
      loadSystemFonts: true,
      defaultFontFamily: 'Helvetica Neue',
    },
  });
  const pngData = resvg.render();
  fs.writeFileSync(outPath, pngData.asPng());
  return outPath;
}

function formatDateLabel() {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).toUpperCase();
}

export function generateOverlays({
  workDir,
  templateId,
  activity,
  customerName,
  location,
  brandName = 'APEX ADVENTURES',
}) {
  fs.mkdirSync(workDir, { recursive: true });

  const cleanActivity = (activity || 'Adventure').trim().toUpperCase();
  const cleanLocation = (location || 'Mountain Base').trim().toUpperCase();
  const cleanName = (customerName || '').trim();
  const dateLabel = formatDateLabel();

  const subtitleParts = [cleanLocation, cleanName ? `FT. ${cleanName.toUpperCase()}` : dateLabel].filter(Boolean);
  const subtitle = subtitleParts.join('  •  ');

  // 1. Intro / Hook overlay (1080x1920 transparent)
  let introSvg = '';
  if (templateId === 'before-after-hook') {
    const hookText = `3 SECONDS BEFORE ${cleanActivity}...`;
    const pillWidth = Math.min(920, Math.max(520, hookText.length * 25 + 90));
    const pillX = (1080 - pillWidth) / 2;
    introSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
        <defs>
          <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.55"/>
          </filter>
        </defs>
        <rect x="${pillX}" y="350" width="${pillWidth}" height="96" rx="22" fill="#FFFFFF" fill-opacity="0.96" filter="url(#shadow)"/>
        <text x="540" y="411" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="36" font-weight="800" fill="#111827" letter-spacing="1">${escapeXml(hookText)}</text>
        <rect x="340" y="472" width="400" height="48" rx="24" fill="#111827" fill-opacity="0.72"/>
        <text x="540" y="504" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="22" font-weight="700" fill="#FBBF24" letter-spacing="2.5">${escapeXml(cleanLocation)}</text>
      </svg>`;
  } else if (templateId === 'cinematic-travel') {
    introSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#000000" stop-opacity="0.58"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="1080" height="440" fill="url(#topFade)"/>
        <text x="84" y="190" font-family="Helvetica Neue, Arial, sans-serif" font-size="24" font-weight="600" fill="#FDE68A" letter-spacing="5">${escapeXml(dateLabel)}</text>
        <text x="84" y="268" font-family="Helvetica Neue, Arial, sans-serif" font-size="62" font-weight="800" fill="#FFFFFF" letter-spacing="2">${escapeXml(cleanActivity)}</text>
        <text x="84" y="324" font-family="Helvetica Neue, Arial, sans-serif" font-size="28" font-weight="500" fill="#E5E7EB" letter-spacing="3">${escapeXml(subtitle)}</text>
        <line x1="84" y1="354" x2="260" y2="354" stroke="#F97316" stroke-width="5" stroke-linecap="round"/>
      </svg>`;
  } else if (templateId === 'photo-flash-cut') {
    introSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="pillGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#EC4899"/>
            <stop offset="100%" stop-color="#8B5CF6"/>
          </linearGradient>
        </defs>
        <rect x="290" y="210" width="500" height="54" rx="27" fill="url(#pillGrad)"/>
        <text x="540" y="245" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="24" font-weight="800" fill="#FFFFFF" letter-spacing="3">FLASH RECAP • ${escapeXml(dateLabel)}</text>
        <text x="540" y="352" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="68" font-weight="900" fill="#FFFFFF" stroke="#000000" stroke-width="6" paint-order="stroke" letter-spacing="2">${escapeXml(cleanActivity)}</text>
        <text x="540" y="408" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="28" font-weight="700" fill="#F3E8FF" letter-spacing="3">${escapeXml(subtitle)}</text>
      </svg>`;
  } else {
    // beat-drop-adrenaline default
    introSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="fireGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#FF4D2D"/>
            <stop offset="100%" stop-color="#FFB800"/>
          </linearGradient>
        </defs>
        <rect x="330" y="220" width="420" height="52" rx="14" fill="url(#fireGrad)"/>
        <text x="540" y="255" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="24" font-weight="900" fill="#111827" letter-spacing="3">ADRENALINE MODE</text>
        <text x="540" y="365" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="78" font-weight="900" fill="#FFFFFF" stroke="#09090B" stroke-width="10" paint-order="stroke" letter-spacing="2">${escapeXml(cleanActivity)}</text>
        <rect x="200" y="400" width="680" height="52" rx="26" fill="#09090B" fill-opacity="0.72"/>
        <text x="540" y="434" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="25" font-weight="700" fill="#FDE047" letter-spacing="3">${escapeXml(subtitle)}</text>
      </svg>`;
  }

  const introPath = renderSvgToPng(introSvg, path.join(workDir, 'overlay_intro.png'));

  // 2. Action Drop Overlay (used on beat drop / after hook)
  let actionPath = null;
  if (templateId === 'before-after-hook' || templateId === 'beat-drop-adrenaline') {
    const badgeText = templateId === 'before-after-hook' ? 'FEAR TO GLORY' : 'THE DROP';
    const actionSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
        <rect x="280" y="310" width="520" height="84" rx="18" fill="#EF4444" fill-opacity="0.95"/>
        <text x="540" y="366" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="40" font-weight="900" fill="#FFFFFF" letter-spacing="4">${escapeXml(badgeText)}</text>
      </svg>`;
    actionPath = renderSvgToPng(actionSvg, path.join(workDir, 'overlay_action.png'));
  }

  // 3. Persistent subtle brand watermark + lower-safe tag
  const watermarkSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
      <defs>
        <linearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.58"/>
        </linearGradient>
      </defs>
      <rect x="0" y="1560" width="1080" height="360" fill="url(#bottomFade)"/>
      <rect x="64" y="1685" width="380" height="58" rx="29" fill="#09090B" fill-opacity="0.55" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="2"/>
      <circle cx="96" cy="1714" r="9" fill="#FF4D2D"/>
      <text x="120" y="1722" font-family="Helvetica Neue, Arial, sans-serif" font-size="22" font-weight="800" fill="#FFFFFF" letter-spacing="2">${escapeXml(brandName)}</text>
      <text x="68" y="1782" font-family="Helvetica Neue, Arial, sans-serif" font-size="22" font-weight="600" fill="#D1D5DB" letter-spacing="1.5">${escapeXml(cleanLocation)} • ${escapeXml(cleanActivity)}</text>
    </svg>`;
  const watermarkPath = renderSvgToPng(
    watermarkSvg,
    path.join(workDir, 'overlay_watermark.png')
  );

  // 4. Outro Badge (last 1.4s)
  const outroSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
      <rect x="0" y="0" width="1080" height="1920" fill="#09090B" fill-opacity="0.38"/>
      <rect x="190" y="840" width="700" height="230" rx="34" fill="#111827" fill-opacity="0.9" stroke="#FF4D2D" stroke-width="4"/>
      <text x="540" y="925" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF" letter-spacing="4">${escapeXml(brandName)}</text>
      <text x="540" y="980" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="26" font-weight="600" fill="#FBBF24" letter-spacing="2.5">${escapeXml(cleanActivity)} • ${escapeXml(cleanLocation)}</text>
      <text x="540" y="1028" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="22" font-weight="500" fill="#9CA3AF" letter-spacing="1.5">${cleanName ? `STARRING ${escapeXml(cleanName.toUpperCase())}` : 'BOOK YOUR NEXT THRILL'}</text>
    </svg>`;
  const outroPath = renderSvgToPng(outroSvg, path.join(workDir, 'overlay_outro.png'));

  return {
    introPath,
    actionPath,
    watermarkPath,
    outroPath,
  };
}
