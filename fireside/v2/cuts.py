"""Step 1: quantize room + sky to the shared palette at 512x288 / 544 and preview the masks."""
from PIL import Image
import numpy as np, colorsys, palette as P
room=Image.open('room_gen.jpg').convert('RGB').resize((512,288), Image.LANCZOS)
skyg=Image.open('sky_gen.jpg').convert('RGB')
pal=P.build([room, skyg.resize((512,288),Image.LANCZOS)], n=38)
np.save('pal.npy', pal)
R=P.mapimg(room,pal)[9:279]          # layer: 512x270, scene x = layer x - 16
Image.fromarray(R).save('room_layer.png')
# sky: crop inside the window frame, width 544, fence at scene row 190
x0,x1,y0,y1=75,1205,162,640
sk=skyg.crop((x0,y0,x1,y1)); s=544/(x1-x0)
sk=sk.resize((544, round((y1-y0)*s)), Image.LANCZOS)
S=np.zeros((270,544,3),np.uint8)
off=27
top=np.asarray(sk)[0:2].reshape(-1,3).mean(0); bot=np.asarray(sk)[-2:].reshape(-1,3).mean(0)
S[:]=top; S[off:off+sk.height]=np.asarray(sk)[:max(0,min(sk.height,270-off))]
S[off+sk.height:]=bot
S=P.mapimg(Image.fromarray(S),pal)
Image.fromarray(S).save('sky_layer.png')
print(len(pal), sk.size)
Image.fromarray(R).resize((2048,1080),Image.NEAREST).save('room_layer_4x.png')
Image.fromarray(S).resize((2176,1080),Image.NEAREST).save('sky_layer_4x.png')
