# 03: Lost connections and wrong settings

**What to build:** it can be seen when F1 has no contact with the server, and why, and it comes back by itself.

**Blocked by:** 01

- [x] "Connected" is false while there is no contact, and nobody is shown as being there
- [x] The plugin tries again by itself, with longer and longer pauses
- [x] Those who are there when the contact is back have not just come
- [x] A server that says nothing is discovered
- [x] A wrong login is tried only once, and the plugin says what is wrong without showing the password
- [x] A missing or wrong setting in `.env` is named
