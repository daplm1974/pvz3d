from PIL import Image
src = r'D:\xx\pvz3d\qa_out'
for name, box in [('z00', (120, 300, 420, 470)), ('z08', (80, 250, 400, 420)), ('z13', (0, 250, 400, 470)), ('z11', (380, 250, 758, 470))]:
    i = Image.open(src + '\\seq' + name[1:] + '.png').convert('RGB').crop(box)
    i = i.resize((i.width * 2, i.height * 2), Image.NEAREST)
    i.save(src + '\\' + name + '.png')
print('ok')
