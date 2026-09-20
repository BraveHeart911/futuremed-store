#!/bin/bash

# Create output directory
mkdir -p frames

# Base image (the expanded clean reference)
BASE="expanded_base.png"

echo "Generating 192 frames..."

# Pre-generate mist variations to save time
for M in {1..8}; do
  W=$((290 + M * 2))
  H1=$((10 - M))
  H2=$((140 + M))
  magick -size 320x160 xc:transparent -fill "rgba(255,255,255,0.$((3 + M%3)))" \
    -draw "polygon $W,80 10,$H1 10,$H2" -blur 0x15 mist_$M.png
done

for i in {0..191}; do
  # Pad index to 3 digits
  IDX=$(printf "%03d" $i)
  
  # Select mist variation using sine-like pattern for looping
  # A simple ping-pong 1-8-1
  M=$(( (i % 14) + 1 ))
  if [ $M -gt 8 ]; then
    M=$(( 16 - M ))
  fi
  
  # Mist x offset slightly jitters
  MX=$((70 - (i % 3)))
  
  # Red light opacity jitters slightly
  OP=$(( 70 + (i % 5)*5 ))
  
  magick $BASE \
    \( mist_$M.png -geometry +$MX+477 \) -composite \
    \( red_light.png -evaluate set $OP% -geometry +335+532 \) -composite \
    frames/frame_$IDX.jpg

  if [ $((i % 24)) -eq 0 ]; then
    echo "Frame $i"
  fi
done

echo "Encoding MP4..."
ffmpeg -y -framerate 24 -i frames/frame_%03d.jpg -c:v libx264 -pix_fmt yuv420p -b:v 2000k -t 8 hero-motion.mp4

echo "Encoding WebM..."
ffmpeg -y -framerate 24 -i frames/frame_%03d.jpg -c:v libvpx-vp9 -b:v 1500k -pix_fmt yuva420p -t 8 hero-motion.webm

echo "Generating fallback image..."
cp frames/frame_000.jpg hero-fallback.jpg

echo "Done!"
