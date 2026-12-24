# Prototype: the look of the Explorer

Throwaway code for [ticket 01 of 5.5](../../../plan/5.5-the-look-of-the-ui/tickets/01-prototypes-to-choose-from.md). It is on the branch `prototype/look`, and never goes to `main`. All objects are made up.

The questions: which layout gives the selected object the best use of the page, and is a UI library worth having?

    cd plugins/explorer/prototype
    bun install
    bun run dev      # shows the address to open
    bun run build    # makes dist/look.html, one file that can be opened by itself
    bun run sizes    # what each set of controls adds to the page

The bar at the bottom switches the layout, the controls (our own, or Reka UI), where descriptions are, and the colours.
