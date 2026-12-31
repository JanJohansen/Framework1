# 01: The picture on a page

**What to build:** `VideoPicture` of the SDK, which shows a video output on any page.

**Blocked by:** None

- [x] It shows `mjpeg`, also on a page without HTTPS
- [x] It shows `fmp4` with the codec that the start data has, and changes to `mjpeg` when the browser cannot play it
- [x] It receives only while it is seen, and begins again when it is seen again
- [x] It shows a progress indicator until there is a picture, says what is wrong, and tries again by itself
- [x] It says when no new picture comes
- [x] The value type `video@1` and its two formats are in the architecture and the guide
