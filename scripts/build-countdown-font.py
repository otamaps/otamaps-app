#!/usr/bin/env python3
"""
Builds targets/lesson-activity/OtaMapsCountdown-Bold.ttf from the Inter variable font.

The lesson card's countdown is the system's own timer text, the only text a Live
Activity can keep ticking by itself, and it draws its hour and minute fields
separated by ":" (or "." in some locales). In this font those two characters are
drawn as an "h" followed by a space, so "1:35" reads "1h 35" without the card
doing any arithmetic. The digits are given equal widths, since the card clips the
seconds off by position and needs every digit to take the same room.

Inter stands in for San Francisco, which it closely resembles and which cannot be
used here: Apple's license does not allow a modified copy of SF to be shipped, and
a fallback to the system font drew a lighter weight than the one measured on a
real Lock Screen. Everything the card shows must come from this one font, so what
is measured is what is drawn.

Inter is licensed under the SIL Open Font License 1.1; this is a modified subset
of it, under the same license (see OtaMapsCountdown-LICENSE.txt).

Get the source and run (from the repository root):
  curl -L -o /tmp/Inter-var.ttf \
    "https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf"
  python3 -m venv /tmp/fonts && /tmp/fonts/bin/pip install fonttools
  /tmp/fonts/bin/python scripts/build-countdown-font.py /tmp/Inter-var.ttf
"""
import copy
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SOURCE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/Inter-var.ttf"
OUTPUT = "targets/lesson-activity/OtaMapsCountdown-Bold.ttf"

WEIGHT = 700            # bold, to match the card's heavy numbers
OPTICAL_SIZE = 28       # Inter's display cut, which suits a 30pt figure
SEPARATOR_GAP = 0.10    # of the em, the space after the "h" so it reads "1h 35"

# 1. A static bold instance of the variable font.
font = instancer.instantiateVariableFont(
    TTFont(SOURCE), {"wght": WEIGHT, "opsz": OPTICAL_SIZE}, inplace=False
)

# 2. A subset: the digits, the two separators, "h" (copied below), and a space.
options = subset.Options()
options.layout_features = []          # no kerning or alternates to disturb the widths
options.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]
options.notdef_outline = True
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=[*range(0x30, 0x3A), 0x3A, 0x2E, 0x68, 0x20])
subsetter.subset(font)

cmap = font.getBestCmap()
glyf, hmtx = font["glyf"], font["hmtx"]
upm = font["head"].unitsPerEm

# 3. Equal-width digits: every digit gets the widest one's advance, centred.
digit_advance = max(hmtx[cmap[code]][0] for code in range(0x30, 0x3A))
for code in range(0x30, 0x3A):
    name = cmap[code]
    advance, _ = hmtx[name]
    shift = (digit_advance - advance) // 2
    glyph = glyf[name]
    if glyph.isComposite():
        for component in glyph.components:
            component.x += shift
    elif glyph.numberOfContours:
        glyph.coordinates.translate((shift, 0))
    glyph.recalcBounds(glyf)
    hmtx[name] = (digit_advance, glyph.xMin if glyph.numberOfContours else 0)

# 4. ":" and "." both become an "h" with a space after it, sharing one glyph so
#    the two can never drift apart.
h_name = cmap[0x68]
h_advance, _ = hmtx[h_name]
separator = cmap[0x3A]
glyf[separator] = copy.deepcopy(glyf[h_name])
glyf[separator].recalcBounds(glyf)
hmtx[separator] = (h_advance + int(SEPARATOR_GAP * upm), glyf[separator].xMin)
for table in font["cmap"].tables:
    if table.isUnicode():
        table.cmap[0x2E] = separator

# 5. Its own name, so it cannot be mistaken for Inter.
FAMILY, STYLE = "OtaMaps Countdown", "Bold"
for record in font["name"].names:
    if record.nameID == 1:
        record.string = FAMILY
    elif record.nameID == 2:
        record.string = STYLE
    elif record.nameID == 3:
        record.string = "OtaMapsCountdown-Bold;derived from Inter"
    elif record.nameID == 4:
        record.string = f"{FAMILY} {STYLE}"
    elif record.nameID == 6:
        record.string = "OtaMapsCountdown-Bold"

font.save(OUTPUT)
print("wrote", OUTPUT, f"(em {upm}, digit advance {digit_advance})")
