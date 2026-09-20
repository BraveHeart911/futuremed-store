const { createCanvas, loadImage } = require('canvas');
const fs = require('fs');

async function main() {
  const img = await loadImage('attached_assets/candela-dcd-production/clean_hero_ref.png');
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  
  ctx.drawImage(img, 0, 0);
  
  ctx.fillStyle = 'red';
  ctx.beginPath();
  // Guessing aperture is around x=50, y=380
  ctx.arc(50, 380, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'blue';
  ctx.beginPath();
  ctx.arc(40, 420, 10, 0, Math.PI * 2);
  ctx.fill();
  
  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync('test_coordinates.png', buffer);
}

main();