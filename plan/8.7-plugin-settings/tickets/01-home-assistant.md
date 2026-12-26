# 01: Home Assistant is set up in Admin

**What to build:** an administrator sets the address and the token in Admin, and the plugin connects.

**Blocked by:** None

- [x] The address and the token are fields of the configuration, and the token is secret
- [x] When one is missing, the plugin says which, and where it is set
- [x] The plugin connects again as soon as they are changed, also after a token that was not accepted
- [x] Another Home Assistant replaces the devices of the one before
- [x] The window in Admin says what is wrong with the plugin
- [x] The token is in no log, object or error
- [x] The plugin no longer reads `.env`, and the browser tests cannot reach a real home
- [x] The backup page no longer says that the token is left out, but that a backup must be kept private
