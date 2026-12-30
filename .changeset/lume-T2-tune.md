---
"@qubo/blocks": minor
"qubo-admin": minor
"qubo-storefront": minor
---

Fine-tune: every block and section can now be nudged per screen width. At the bottom of the
block settings you set an offset, scale, rotation, width and height limits, margins (negative
ones overlap the neighbour), order, layer, opacity, or hide the block from a width upwards. A
value set at one width applies to wider screens until another width overrides it. With the
group focused, the arrow keys move the block by 1 px, or 10 with Shift. Tuned blocks are marked
in the outline and on the selection label, and can be reset per width or all at once.

Site builders also get a Custom CSS box per block, scoped to that block. It is checked when
saved and when shown, never offered to merchants or to the AI, and the theme Doctor lists every
box on the page as a warning.

In the Studio a block now sits in the page exactly as on the site (no extra wrapper around it),
so order, hiding, widths and margins behave the same in both. Pages that use none of this are
unchanged.
