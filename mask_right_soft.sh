#!/bin/bash
magick -size 1920x1080 xc:black -fill white -draw "rectangle 1550,0 1920,1080" -blur 0x10 mask_soft.png
magick original_frame.png attached_assets/candela-dcd-production/sage_bg.png mask_soft.png -composite clean_final_base3.png
magick clean_final_base3.png -crop 800x1080+1120+0 check_clean_final3.png
