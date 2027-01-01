# 20: What the owner found when an agent read aloud

**What to build:** reading aloud works also when the graphics card is full, and one sees whether it is on. The owner tried it with an agent, 2027-01-01.

**Blocked by:** None

**Decided by the owner, 2027-01-01:** the settings of Speech have two ordered lists, one for speaking and one for hearing. The model that is chosen at the object is tried first, and then those of the list that know the language. Pocket TTS is last for English, since it needs no graphics card. Danish has no such model yet.

- [x] One sees at once whether Read aloud is on or off
- [x] When a model cannot be loaded, such as when VoxCPM2 needs 7.5 GB and 3.2 GB are free, the next model in a list is used, and at last one that needs no graphics card
- [x] The models that speak are in a list in the order in which they are tried. The same goes for those that hear
- [x] One sees which model was used, and why not the first
