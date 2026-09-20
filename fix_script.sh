#!/bin/bash
echo "Generating red dot and mist..."
# Make mist
for M in {1..8}; do
  W=$((190 + M * 2))
  H1=$((20 - M))
  H2=$((140 + M))
  OP=$((4 + M%3)) # 0.4, 0.5, 0.6
  magick -size 200x160 xc:transparent -fill "rgba(255,255,255,0.$OP)" \
    -draw "polygon $W,80 10,$H1 10,$H2" -blur 0x20 mist_$M.png
done

# Red dot anchor is ~ (25, 415)
magick -size 100x100 xc:transparent -fill red -draw "circle 50,50 50,58" -blur 0x3 red_light_base.png

echo "Building frames..."
mkdir -p frames_final

for i in {0..191}; do
  IDX=$(printf "%03d" $i)
  M=$(( (i % 14) + 1 ))
  if [ $M -gt 8 ]; then M=$(( 16 - M )); fi
  
  DOT_OP=$(echo "scale=2; 0.6 + 0.05 * ($M % 5)" | bc)
  magick red_light_base.png -channel A -evaluate multiply $DOT_OP +channel red_dot_$M.png

  MX=$((-140 - (i % 3)))
  
  magick clean_final_base.png \
    \( mist_$M.png -geometry +$MX+335 \) -composite \
    \( red_dot_$M.png -geometry -23+365 \) -composite \
    frames_final/frame_$IDX.jpg

  if [ $((i % 48)) -eq 0 ]; then echo "Frame $i"; fi
done

echo "Encoding..."
ffmpeg -v error -y -framerate 24 -i frames_final/frame_%03d.jpg -c:v libx264 -pix_fmt yuv420p -b:v 2000k -t 8 hero-motion.mp4
ffmpeg -v error -y -framerate 24 -i frames_final/frame_%03d.jpg -c:v libvpx-vp9 -b:v 1500k -pix_fmt yuva420p -t 8 hero-motion.webm
cp frames_final/frame_000.jpg hero-fallback.jpg
echo "Done!"
