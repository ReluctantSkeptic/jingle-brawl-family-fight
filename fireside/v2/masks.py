from PIL import Image
import numpy as np, colorsys
R=np.asarray(Image.open('room_layer.png')).astype(int)
H,W,_=R.shape
mx=R.max(2); mn=R.min(2); V=mx/255; S=np.where(mx>0,(mx-mn)/np.maximum(mx,1),0)
r,g,b=R[...,0],R[...,1],R[...,2]
def rect(x0,y0,x1,y1):  # scene coords -> layer mask
    m=np.zeros((H,W),bool); m[y0:y1, x0+16:x1+16]=True; return m
glass=(rect(8,58,30,145)|rect(46,76,162,176)|rect(350,86,416,206)) & (b>r+12) & (mx<110)
# left cluster (tree + presents)
cl=rect(0,62,92,269)
treeish=((g>r*0.85)&(g>b)&(mx<170)) | ((S>0.45)&(V>0.35)) | ((mx<70)&(g>=b))
floorlike=(S<0.32)&(V>0.5)
cluster=cl & treeish & ~floorlike & ~glass
# clean: keep cluster pixels with >=3 cluster neighbours
def nb(m):
    p=np.pad(m,1); return sum(np.roll(np.roll(p,dy,0),dx,1)[1:-1,1:-1] for dy in (-1,0,1) for dx in (-1,0,1))
for _ in range(2): cluster=cluster & (nb(cluster)>=4)
for _ in range(2): cluster=cluster | (cl & (nb(cluster)>=6))
out=R.copy().astype(np.uint8)
vis=out.copy(); vis[glass]=[255,0,255]; vis[cluster]=(vis[cluster]*0.4+np.array([0,255,0])*0.6).astype(np.uint8)
Image.fromarray(vis).crop((0,40,200,270)).resize((800,920),Image.NEAREST).save('mask_vis.png')
np.save('glass.npy',glass); np.save('cluster.npy',cluster)
print(glass.sum(), cluster.sum())
