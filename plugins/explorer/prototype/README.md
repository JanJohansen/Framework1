# Prototype: the look of the Explorer

Throwaway code for [tickets 01 and 02 of 5.5](../../../plan/5.5-the-look-of-the-ui/spec.md). It is on the branch `prototype/look`, and never goes to `main`. All objects are made up.

    cd plugins/explorer/prototype
    bun install
    bun run dev      # shows the address to open
    bun run build    # makes dist/look.html, one file that can be opened by itself

The first commit compares two layouts, and our own controls with Reka UI. After it, only what the owner chose is left. The bar at the bottom switches what is still open.
