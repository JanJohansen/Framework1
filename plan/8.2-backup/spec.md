# Spec: backup

Everything that somebody has made and decided in F1 is in one file on one disk. This part copies it each night, lets an administrator download it, and puts it back. It is also how F1 is moved to the home server.

[How it works](../../docs/design/backup.md)

## What it does

- F1 makes a backup each night by itself, and keeps the last 14.
- Admin has a card with the backups there are, where they are, and what is wrong if one could not be made.
- An administrator can download one, or a copy of how F1 is now, and can upload one from another F1.
- An administrator can put one back. F1 first saves how it is now, and then restarts by itself.

## Decisions

The owner agreed to these, 2026-12-26:

- **All that is in `framework1.sqlite` is in a backup:** flows, script types, approved clients, configuration, tags and the ages of the recording policies. **History is a choice of its own,** since it grows large.
- **The token in `.env` is not in it,** and the page says so.
- **It is made each night by itself, and the last 14 are kept** in a folder that can be on another disk. A button in Admin downloads one.
- **It is put back in Admin, by an administrator,** after F1 has saved a copy of how it is now. F1 then restarts.

Chosen while designing it, and easy to change:

- The two parts are two files, so that history can be left out, and one can be put back without the other.
- The time is 03:00, and nightly backups of history are off until an administrator says how many to keep.
- The folder is chosen in `.env` and not on the page, so that a browser cannot make F1 write anywhere on the computer.

## Out of scope

- Sending backups to another computer or a cloud service. The folder can be one that something else copies
- Encrypting them
- What is in `.env`

## Tickets

| Ticket | Status |
| --- | --- |
| [01 A backup each night](tickets/01-a-backup-each-night.md) | Done |
| [02 Downloading and uploading](tickets/02-downloading-and-uploading.md) | Done |
| [03 Putting one back](tickets/03-putting-one-back.md) | Done |
| [04 The name of a backup of history](tickets/04-the-name-of-history.md) | Done |
