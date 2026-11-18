#!/usr/bin/env sh
# Renders the installed-app icons in public/icons/ from src/assets/app-icon.svg (full-bleed square artwork).
# Re-run when that file changes. Requires ImageMagick with librsvg.
# - icon-192/512: "any" purpose, shown as-is (desktop install): rounded corners baked in;
# - maskable-512: Android crops it to its own shape (circle, squircle): full bleed, key content in the middle 80 %;
# - apple-touch-icon (180): iOS rounds the corners itself and fills transparency with black: full bleed.
# The favicon (public/favicon.svg) is a separate, simpler drawing: it must read at 16 px.
set -e
cd "$(dirname "$0")/.."
art=$(sed 's/<svg [^>]*>//; s/<\/svg>\s*$//' src/assets/app-icon.svg)
rounded=$(mktemp --suffix=.svg)
cat > "$rounded" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <clipPath id="r"><rect width="100" height="100" rx="22"/></clipPath>
  <g clip-path="url(#r)">$art</g>
</svg>
SVG
render() { magick -background none -density 600 "$1" -resize "$2x$2" -depth 8 -strip "public/icons/$3.png"; }
mkdir -p public/icons
render "$rounded" 192 icon-192
render "$rounded" 512 icon-512
render src/assets/app-icon.svg 512 maskable-512
render src/assets/app-icon.svg 180 apple-touch-icon
rm "$rounded"
echo "public/icons/ written"
