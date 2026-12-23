import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

def poly(W,H,pts):
    im=Image.new('L',(W,H)); ImageDraw.Draw(im).polygon(pts,fill=255); return np.asarray(im)>0

def pane_mask(R):
    """Glass holes for the yard layer. panes = the glass rectangles/quads inside the frames (layer coords).
    glass = pane pixels that are really glass (sky, outdoor trees, snow) - never the foreground Christmas tree,
    and never furniture standing in front of the glass (bench back, candles)."""
    H,W,_=R.shape
    r,g,b=R[...,0],R[...,1],R[...,2]
    L=R.mean(2)
    yy,xx=np.mgrid[0:H,0:W]
    # far-left tall corner window, two panes in perspective (top and sill slope)
    p1=poly(W,H,[(43,43),(55,51),(55,172),(43,175)])
    p2=poly(W,H,[(62,57),(73,66),(73,168),(62,170)])
    # big three-pane left window
    p3=np.zeros((H,W),bool); p3[81:162,103:131]=True
    p4=np.zeros((H,W),bool); p4[81:162,133:160]=True
    p5=np.zeros((H,W),bool); p5[81:162,162:185]=True
    # big right floor-to-ceiling window, two panes; top frame steps down to the right
    p6=np.zeros((H,W),bool); p6[41:193,317:365]=True
    p7=np.zeros((H,W),bool); p7[45:198,368:415]=True
    panes=p1|p2|p3|p4|p5|p6|p7
    right=p6|p7
    blue=(b>r+8)
    snow=(L>95)&(b>=r-6)&(b>=g-4)
    glassish=blue|snow
    glass=panes&glassish
    # dark outdoor-tree pixels enclosed by glass are glass too
    glass=ndimage.binary_closing(glass,iterations=1)&panes
    lab,n=ndimage.label(glass)
    # keep only components that touch the pane interior top area? (filled below)
    filled=ndimage.binary_fill_holes(glass)
    glass|=filled&panes
    return glass,panes,right&~glass,right
