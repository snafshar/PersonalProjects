"""Render one UTF-8 language pair, never the translated document.

GdkPixbuf's SVG loader uses Pango for mixed scripts and font fallback. Return
only the glyph coverage to the local PDF writer. Text nodes are escaped and
the input has already been checked for allowed language-name characters.
"""
from html import escape
import json
import sys
import gi

gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf

source, target = json.loads(sys.stdin.readline())
# Isolate each name so that two RTL names still appear in source-to-target
# order on this English line. For long combinations, use both halves of the row.
lines = ["\u2068" + source + "\u2069 to \u2068" + target + "\u2069"]
if len(source) + len(target) > 35:
    lines = ["\u2068" + source + "\u2069", "to \u2068" + target + "\u2069"]
w, h = 6400, 144 * len(lines)
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}">'
for index, text in enumerate(lines):
    svg += (f'<text x="{w // 2}" y="{96 + index * 144}" text-anchor="middle" '
            'font-family="Noto Sans, sans-serif" font-weight="bold" font-size="80">'
            + escape(text) + '</text>')
loader = GdkPixbuf.PixbufLoader.new_with_type("svg")
loader.write((svg + '</svg>').encode('utf-8'))
loader.close()
image = loader.get_pixbuf()
assert image.get_n_channels() == 4 and image.get_rowstride() == 4 * w
alpha = image.get_pixels()[3::4]
rows = [alpha[y:y+w] for y in range(0, len(alpha), w)]
left = min(w - len(line.lstrip(b'\0')) for line in rows)
right = max(len(line.rstrip(b'\0')) for line in rows)
assert left > 0 and left < right and right < w
sys.stdout.buffer.write(f'{right-left} {h}\n'.encode('ascii'))
sys.stdout.buffer.write(b''.join(line[left:right] for line in rows))
