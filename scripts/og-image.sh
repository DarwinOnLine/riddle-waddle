#!/usr/bin/env sh
# Renders public/og-image.png (1200x630, the size social networks expect for link previews)
# from src/assets/logo.svg on the default theme background. Re-run when the logo changes.
# Requires ImageMagick with librsvg.
set -e
cd "$(dirname "$0")/.."
logo=$(sed 's/<svg [^>]*>//; s/<\/svg>\s*$//' src/assets/logo.svg)
tmp=$(mktemp --suffix=.svg)
cat > "$tmp" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="bg" cx="20%" cy="0%" r="110%">
      <stop offset="0" stop-color="#dff3ff"/>
      <stop offset="1" stop-color="#b7e0f7"/>
    </radialGradient>
    <filter id="shadow" x="-5%" y="-5%" width="110%" height="120%">
      <feDropShadow dx="0" dy="4" stdDeviation="0" flood-color="#fff" flood-opacity=".8"/>
    </filter>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <g filter="url(#shadow)"><svg x="120" y="155" width="960" height="320" viewBox="0 0 300 100">$logo</svg></g>
</svg>
SVG
magick -background none "$tmp" -strip public/og-image.png
rm "$tmp"
echo "public/og-image.png written"
