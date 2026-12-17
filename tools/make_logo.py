"""Rebuild the ROWER.IN.UA wordmark as SVG (glyph outlines from Cinzel, the closest open Trajan-style serif
to the original logo). The 'O' is replaced by the brand's red spoked wheel, exactly as in the original logo."""
import math, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

font = TTFont(sys.argv[1])
gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font['head'].unitsPerEm
asc = 700  # cap height approx for Cinzel

def glyph_path(ch, x, scale=1.0):
    g = gs[cmap[ord(ch)]]
    pen = SVGPathPen(gs)
    tp = TransformPen(pen, (scale, 0, 0, -scale, x, asc))
    g.draw(tp)
    return pen.getCommands(), g.width * scale

def build(dark='#141212', light='#B9B6B4', red='#E94242', tag=False):
    x = 0; dark_d = []; light_d = []
    d, w = glyph_path('R', x); dark_d.append(d); x += w + 10
    # wheel in place of O
    r = 330; cx = x + r + 8; cy = asc - 345
    wheel = [f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="{r-18}" fill="none" stroke="{red}" stroke-width="36"/>']
    spokes = []
    for i in range(16):
        a = i * math.pi / 8
        spokes.append(f'M{cx:.0f} {cy:.0f}L{cx + (r-30)*math.cos(a):.1f} {cy + (r-30)*math.sin(a):.1f}')
    wheel.append(f'<path d="{" ".join(spokes)}" stroke="{red}" stroke-width="7" opacity=".75"/>')
    wheel.append(f'<circle cx="{cx:.0f}" cy="{cy:.0f}" r="34" fill="{red}"/>')
    x = cx + r + 18
    for ch in 'WER.':
        d, w = glyph_path(ch, x); dark_d.append(d); x += w + 6
    x += 10
    for ch in 'IN.UA':
        d, w = glyph_path(ch, x); light_d.append(d); x += w + 6
    W = x
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -10 {W:.0f} 720" role="img" aria-label="Rower.in.ua">'
           f'<path fill="{dark}" d="{" ".join(dark_d)}"/>' + ''.join(wheel) +
           f'<path fill="{light}" d="{" ".join(light_d)}"/></svg>')
    return svg

out = sys.argv[2]
open(out + '/logo.svg', 'w').write(build())
open(out + '/logo-inverse.svg', 'w').write(build(dark='#FFFFFF', light='#8E8A88'))
# favicon: wheel only
fav = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#141212"/>'
       '<circle cx="32" cy="32" r="21" fill="none" stroke="#E94242" stroke-width="5"/>' +
       ''.join(f'<path d="M32 32L{32+19*math.cos(i*math.pi/6):.1f} {32+19*math.sin(i*math.pi/6):.1f}" stroke="#E94242" stroke-width="1.6"/>' for i in range(12)) +
       '<circle cx="32" cy="32" r="4.5" fill="#E94242"/></svg>')
open(out + '/favicon.svg', 'w').write(fav)
print('ok')
