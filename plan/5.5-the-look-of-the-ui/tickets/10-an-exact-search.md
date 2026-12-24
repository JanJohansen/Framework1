# 10: An exact search

**What to build:** Words in "double quotes" are found exactly as they are written.

**Blocked by:** None

Without quotes, the search finds a word anywhere, so "lamp" also finds "Lampshade". That stays.

- [ ] `"lamp"` finds the whole word only: "Reading lamp", but not "Lampshade"
- [ ] `"living room"` finds the two words next to each other, in that order
- [ ] Capital and small letters make no difference, as in the rest of the search
- [ ] Words with and without quotes can be combined, and all of them must be found
- [ ] A quote that is not closed yet, while one is typing, does not empty the list
- [ ] It works the same in the list and in the search of the top bar, and the search field says on hover that it is possible
