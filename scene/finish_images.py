import numpy as np,sys
from PIL import Image,ImageFilter,ImageChops
def bloom(src,out,q):
    im=Image.open(src).convert('RGB');hi=im.point(lambda v:max(0,int((v-185)*3.2)));w=im.width
    g=ImageChops.add(hi.filter(ImageFilter.GaussianBlur(w/28)).point(lambda v:int(v*.5)),hi.filter(ImageFilter.GaussianBlur(w/160)).point(lambda v:int(v*.25)))
    g=ImageChops.multiply(g,Image.new('RGB',im.size,(255,222,178)));ImageChops.screen(im,g).save(out,quality=q,progressive=True,optimize=True)
import os
if os.path.exists('r/room.png'):bloom('r/room.png','vision/room.jpg',84)
if os.path.exists('r/tall.png'):bloom('r/tall.png','vision/tall.jpg',84)
rng=np.random.default_rng(3);n=512;F=np.fft.fft2(rng.normal(size=(n,n)));k=np.hypot(*np.meshgrid(np.fft.fftfreq(n),np.fft.fftfreq(n)))
def band(a):x=np.real(np.fft.ifft2(F*np.exp(-(k/a)**2)));return x/x.std()
h=band(.22)*.6+band(.08)*.5;e=(np.roll(h,1,0)-h)+(np.roll(h,1,1)-h);p=np.clip(247+e*2.6+0,215,255)
Image.fromarray(np.stack([p,p*.994,p*.982],-1).astype('uint8')).save('vision/paper.jpg',quality=88)
