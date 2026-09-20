#!/bin/bash

# Create output directory
mkdir -p frames

# Base image
BASE="clean_full_base.png"

echo "Generating 192 frames..."

# Generate base red dot first
magick -size 100x100 xc:transparent -fill red -draw "circle 50,50 50,60" -blur 0x5 red_light_base.png

# Pre-generate mist and red dot variations to save time
for M in {1..8}; do
  W=$((190 + M * 2))
  H1=$((20 - M))
  H2=$((140 + M))
  OP=$((5 + M%3)) # 0.5, 0.6, 0.7...
  magick -size 200x160 xc:transparent -fill "rgba(255,255,255,0.$OP)" \
    -draw "polygon $W,80 10,$H1 10,$H2" -blur 0x20 mist_$M.png
    
  # Adjust alpha properly for red dot to avoid white square bug
  DOT_OP=$(echo "scale=2; 0.6 + 0.05 * ($M % 5)" | bc)
  magick red_light_base.png -channel A -evaluate multiply $DOT_OP +channel red_dot_$M.png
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
  MX=$((-5 - (i % 3)))
  
  magick $BASE \
    \( mist_$M.png -geometry +$MX+365 \) -composite \
    \( red_dot_$M.png -geometry +95+395 \) -composite \
    frames/frame_$IDX.jpg

  if [ $((i % 24)) -eq 0 ]; then
    echo "Frame $i"
  fi
done

echo "Encoding MP4..."
ffmpeg -v error -y -framerate 24 -i frames/frame_%03d.jpg -c:v libx264 -pix_fmt yuv420p -b:v 2000k -t 8 hero-motion.mp4

echo "Encoding WebM..."
ffmpeg -v error -y -framerate 24 -i frames/frame_%03d.jpg -c:v libvpx-vp9 -b:v 1500k -pix_fmt yuva420p -t 8 hero-motion.webm

echo "Generating fallback image..."
cp frames/frame_000.jpg hero-fallback.jpg

echo "Done!"
