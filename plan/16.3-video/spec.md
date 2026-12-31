# Spec: Video

Video goes through F1 as sound does, and is seen in flows, on dashboards and in the Explorer. The owner asked for it 2026-12-31, and left the details to the assistant, for a review afterwards.

[Design](../../docs/design/video.md)

## What it does

- A picture on any page shows a video output, and the camera runs only while somebody looks.
- A flow has a node that shows video.
- A browser can be a camera.
- Cameras in Home Assistant, such as those from Reolink, give video. Nothing has to be turned on, as the owner decided 2026-12-31.

## Decisions

Chosen by the assistant, and to be reviewed by the owner: the two formats, that nothing is converted, that the node reads the source itself, and that Home Assistant is asked for video only after a setting has been turned on.

## Out of scope

Recording, motion found by F1, two-way sound, turning a camera, and WebRTC.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The picture on a page](tickets/01-the-picture-on-a-page.md) | To be tried |
| [02 Video in flows, on dashboards and in the Explorer](tickets/02-video-in-flows-dashboards-and-the-explorer.md) | To be tried |
| [03 A browser is a camera](tickets/03-a-browser-is-a-camera.md) | To be tried |
| [04 Cameras in Home Assistant](tickets/04-cameras-in-home-assistant.md) | To be tried |
| [05 Video without a setting](tickets/05-video-without-a-setting.md) | To be tried |
