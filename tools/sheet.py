import sys
from PIL import Image
out, cols, w, *fs = sys.argv[1:]
cols, w = int(cols), int(w)
ims = [Image.open(f'test-output/{f}.png').convert('RGB') for f in fs]
ims = [i.resize((w, i.height * w // i.width)) for i in ims]
h = max(i.height for i in ims); rows = -(-len(ims) // cols)
s = Image.new('RGB', (cols * w, rows * h))
for k, i in enumerate(ims): s.paste(i, ((k % cols) * w, (k // cols) * h))
s.save(f'test-output/{out}.png')
