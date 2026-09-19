from PIL import Image

img = Image.open('attached_assets/candela-dcd-production/reference.png')
print("Format:", img.format, "Size:", img.size, "Mode:", img.mode)

# Save a smaller version to inspect with ReadFile
img.thumbnail((800, 800))
img.save('attached_assets/candela-dcd-production/thumb.png')
