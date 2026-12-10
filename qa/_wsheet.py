from PIL import Image, ImageDraw
import os
src = r'D:\xx\pvz3d\qa_out'
ims = [Image.open(os.path.join(src, 'seq%02d.png' % i)).convert('RGB') for i in range(40)]
w, h = ims[0].size
cols, rows = 2, 4
for sheet in range(5):
    out = Image.new('RGB', (cols * w, rows * h), (20, 20, 20))
    d = ImageDraw.Draw(out)
    for i in range(8):
        idx = sheet * 8 + i
        cx, cy = (i % cols) * w, (i // cols) * h
        out.paste(ims[idx], (cx, cy))
        d.rectangle([cx, cy, cx + 80, cy + 28], fill=(0, 0, 0))
        d.text((cx + 6, cy + 7), 's%02d' % idx, fill=(255, 255, 0))
    out.save(os.path.join(src, 'sheetA%d.png' % sheet))
print('done')
