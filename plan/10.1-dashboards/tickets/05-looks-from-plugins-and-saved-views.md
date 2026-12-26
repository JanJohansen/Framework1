# 05: Looks from plugins, and saved views

**What to build:** a plugin decides how its objects look on a dashboard, and History shows a saved view.

**Blocked by:** 02

- [x] A small SDK has the template of a card, with a heading and a body
- [x] The most specific type decides, as in the Explorer and in flows. A look that fails is replaced by the generic one, which says why
- [x] A saved view is drawn in the size of its card, and follows what happens
- [x] The name leads to the view in History
- [x] The dashboard plugin knows nothing about saved views

**As built:** a saved view on a card can be read at a moment, but not zoomed.
