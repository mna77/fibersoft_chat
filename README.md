# FiberTalk · v4.2.1

Premium team messaging inside Fibersoft ERP: text, emoji, voice notes, photos, videos, files, polls, ERP documents, scheduled messages, reminders and tasks. It is real-time, role-controlled, and carries the Fibersoft ERP logo.

*(The app folder is still `fibersoft_chat`, so existing installs upgrade in place. Users see the name **FiberTalk**.)*

## Compatibility

Tested on **version 15** (15.129) and **version 16** (16.64). One codebase works on both; the app detects the version when it runs.

| | Version 15 | Version 16 |
|---|---|---|
| Desk address | `/app/fibertalk-chat` | `/desk/fibertalk-chat` |
| Launcher (Automatic) | Fibersoft logo in the top navbar | Fibersoft logo in the home top bar and in the dock / sidebar |
| Python / Node | 3.10+ / 18+ | 3.14 / 24 (bench requirement) |

## What's new in 4.2.1

- **74 files instead of 102**, so the whole app can be uploaded to GitHub through the website (100-file limit).
  The 28 font files are now one stylesheet (`public/css/fsc_fonts.css`).
- **Faster pages:** that stylesheet loads only when a user picks a font other than Inter, or opens the font picker.

## What's new in 4.2

**Back to FiberTalk.** The 4.1 name (FiberChat) is retired: module, workspace, the 11 DocTypes (*FiberTalk Room*,
*FiberTalk Message*, *FiberTalk Settings* …) and the chat page (`fibertalk-chat`) are FiberTalk again. `bench migrate`
upgrades in place from 4.1 (FiberChat), 4.0 (FiberTalk) or 3.x (Chat Studio). Chats, messages, members, profiles,
scheduled messages, settings, attached files and recently visited links are kept. Old addresses
(`/app/fibersoft-chat`, `/app/fiberchat-inbox`, the `fiberchat` workspace) open FiberTalk without a "Page not found" message.

**Insights keeps the side menu.** In the compact window, opening *Insights* used to hide the side menu with no way
back. The menu now stays, opening a chat leaves Insights, and on phones Insights has a back button.

**New settings tab: *FiberTalk Settings → Window & Launcher*.** The floating-launcher and mobile options moved here, plus:

| Section | Options |
|---|---|
| Chat window | Open as *Floating window*, *Side panel* (full height on the right) or *Full page* · Default size · On mobile phones open as full-screen window or full page · Users can move the window (drag the title bar) · Users can resize it (drag the corner) · Users can choose their own window style · Reopen the last chat · Close when clicking outside · Close with Esc · Keyboard shortcut (*Ctrl + Alt + C*, *Alt + C* or off) |
| Layout | Default message spacing (Comfortable / Compact) · Labels under the side menu icons · Show the last message in the chat list · Photos in the chat list · Online dots · "typing…" |
| Side menu | Show or hide Mentions, Starred, Scheduled, Archived and Insights for everyone · Let users hide items from their own menu |
| Floating launcher & mobile | Position, size, shape, distances, move aside for other buttons, show on mobile phones, small-screen width, hide on chosen screens |
| Launcher behaviour | Users can drag the floating button (it snaps to the nearest side and stays there) · Effect on a new message: Pulse, Bounce, Shake, Glow or None · Unread count on the launcher · Fade when not in use · Hide while scrolling down · Users can hide the launcher on their own devices |

**New tab in each user's settings: *Window & layout*.** Each user can pick their own window style (floating, side panel,
full page), window size, reset the window position and size, message spacing, menu labels, chat-list previews and photos,
their side menu items, show or hide the launcher on this device, hide it on their phone, choose the new-message effect,
and reset the floating button's position. Choices are remembered per user; window position and size per device.

## What's new in 4.0

**FiberTalk.** The app is now called FiberTalk everywhere. No record name contains "Fibersoft":

| Kind | Names |
|---|---|
| Module | FiberTalk |
| DocTypes (11) | FiberTalk Room, … Room Member, … Message, … Profile, … Settings, … Scheduled, … Allowed Role, … Allowed User, … Blocked User, … Hidden Role, … Group Creator Role |
| Chat page | `/app/fibertalk-chat` (v15), `/desk/fibertalk-chat` (v16) |
| Workspace | FiberTalk |

The old plain names ("Chat Room", "Chat Message" and so on) are also the names used by the separate Frappe chat
app, so the FiberTalk prefix prevents that clash too. `bench migrate` renames everything in place. Chats,
messages, members, profiles, scheduled messages, attachments and access rules are all kept; this was tested by
upgrading a 3.1.1 site with data on v15 and on v16. Old links to `/app/fibersoft-chat` open the new page
straight away. The app folder is still `fibersoft_chat`, so it upgrades in place.

**v16 look.**
- **Neutral (v16) theme:** the new company default. Sites still on the old defaults (Pearl theme, Fibersoft Navy accent) move to it during the upgrade; anyone who chose another theme keeps it.
- **Neutral Ink accent:** the logo tile, welcome art, document cards and the floating button now follow the accent instead of a fixed navy.
- **Dropdowns:** grey v16-style lists, with no blue, in the chat window and on FiberTalk forms.

**Launcher options** (*FiberTalk Settings → Branding → Floating launcher & mobile*):
- **Show FiberTalk on Mobile:** hides the navbar, dock or floating launcher on phones and small screens.
- **Floating button:** 7 positions, distance from the side and from the top or bottom, size and shape.
- **Move aside for other floating buttons:** stacks above the HelpDesk and Fibersoft AI buttons instead of covering them.
- **Hide launcher on these screens.**

**Public channels.** A group admin can switch on *Group info → Public channel*. Everyone who uses FiberTalk can
then find it in **Browse channels** (New chat, or the ⋮ menu), search it and join with one click. People who join
see the earlier history. Channels show a # in the chat list and a "Channel" chip in the header.

**Document discussions.** Every form gets a **Discuss** button that shows the message count, or a red unread count.
It opens, or starts, a FiberTalk group linked to that record:
- **Members:** the person who starts it, plus the document owner and the assigned users. You can change this in *Settings → Features*.
- **Who can join:** anyone who can read the document joins when they click Discuss, and sees the discussion so far. People who can't read the document can't join.
- **In the chat:** the header shows the document type, and *Group info* has a "Discussion about …" card that opens the record.

**Fixes.**
- A fresh install no longer fails with a stale module cache.
- The test suite restores your branding settings after it runs.

## What's new in 3.1.1

- All app files now load with a version stamp (`?v=3.1.1`), so browsers always pick up new files after an update. Before, browsers could keep old cached copies for a long time and mix them with new ones, which left the chat window half-loaded (empty list, no message box).
- If start-up ever fails, the app still loads what it can and shows a short "press Ctrl+Shift+R" notice.

## What's new in 3.1

**Design**
- The window header has **one** expand / collapse button (it switches between large and compact). Full screen is in the ⋮ menu, or you can double-click the header.
- Modern forms replace the old ERP-style pop-ups:
  - **Poll:** option rows you can add and remove; Enter adds the next one.
  - **Task:** pick the assignee by avatar, and the due date with Today / Tomorrow / Friday / In a week.
  - **Share document:** live search for the document type and the document.
  - **Rename group** and **group description**.
- Every form now has inline errors, character counters and a loading state on the button.
- All dialogs, inputs, buttons and toggles are restyled. Active menu icons get a soft duotone fill.

**Fixes**
- **Security:** a specially crafted ERP link in a message could inject HTML. The link name is now escaped.
- "Last seen" never reached other users (a Frappe query quirk drops fields named `*_seen`). It now works. Turning off your own last seen also hides other people's, as the setting says.
- People who have left a group can no longer react in it, see its newer media, or export messages sent after they left.
- Only chat members can send "typing…" to a chat.
- In admin-only groups, only admins can pin messages.
- Admins can't remove themselves by accident (they use Exit group instead).
- Sharing a document you can't open shows a clear message in the form instead of failing later.
- Broadcast no longer creates empty chats with people who blocked you.
- Scheduled messages from someone who has lost chat access are marked Failed instead of being sent.
- Search runs as one database query instead of one per chat, which is faster with many chats.
- The Documents tab of a chat used an `/app` link, which broke on version 16.
- Usernames containing `_` could be matched wrongly in mention and starred lookups.
- Rename fields select the old text, so typing replaces it.
- "Match system" theme now follows the computer's light/dark switch immediately.

## What's new in 3.0

**Name and logo**
- The app is now called **FiberTalk** (app name, window, page, workspace, apps screen).
- The navbar / dock launcher shows the Fibersoft ERP logo with the unread badge. Admins can switch it back to a chat icon (*FiberTalk Settings → Branding → Launcher icon*).
- The window header is light and clean, with a Settings shortcut.

**Modern design**
- A new modern icon set across the whole app.
- A smaller, tighter type scale, slimmer rows, compact composer and header.
- Colourful group avatars.

**Settings center** (gear icon, or the sliders icon in the window header)
- **Profile:** five statuses (Available, Busy, Away, In a meeting, On leave), a custom status with emoji and auto-clear (30 min to "this week"), and About.
- **Appearance:**
  - 9 themes (Pearl, Snow, Sand, Mint, Lavender, Sky, Graphite, Midnight, Deep Ocean) plus Match system
  - 8 fonts (Inter, Plus Jakarta Sans, Manrope, DM Sans, Poppins, Nunito, Roboto, Outfit)
  - 5 text sizes that scale the whole interface
  - 4 message styles (Modern, Solid, Soft, Classic)
  - message spacing, slim side menu and wallpapers
  - a live preview of all of the above
- **Notifications:** 6 tones with volume, groups only when @mentioned, hide message text in pop-ups, and quiet hours.
- **Chats:** Enter to send, spell check, sort chats (recent / unread first / A–Z), 24-hour clock, window size, mark all as read, clear drafts.
- **Privacy:** last seen, read receipts, and a blocked list with Unblock.
- **Quick replies** and **Shortcuts**.

**More features**
- **Hide Administrator:** on by default. Administrator does not appear in contacts, search, new chat, broadcast, group pickers or @mentions. You can also hide any other users (*FiberTalk Settings → Access → Directory*).
- **@all** in groups notifies every member, even those who muted the group (admins can turn it off).
- **Drafts** survive a page reload, with a **Drafts** filter chip.
- Busy, In a meeting, On leave and quiet hours silence alerts; @mentions still get through.
- **Company defaults** (*FiberTalk Settings → Branding*): default theme, font, text size and message style. Each user can override them.
- **Fix:** muting a chat for 8 hours / 1 week, and disappearing messages, now use the exact time (before, they were cut to midnight).

Every feature can be switched off in *FiberTalk Settings → Features*.

## Upgrade (from any earlier version)

```bash
cd /cloudclusters/erpnext/frappe-bench
cd apps/fibersoft_chat && git pull && cd ../..     # or copy the new files over
bench build --app fibersoft_chat
bench --site default migrate
supervisorctl restart all
```

`migrate` renames the app title to FiberTalk, maps old theme choices to the new themes, replaces the old "Chat" workspace with "FiberTalk", and fills defaults for the new settings. Chats, messages and user settings are kept.

Files changed or added in 3.0: everything under `fibersoft_chat/`. The simplest way is to replace the whole `apps/fibersoft_chat` folder. The new files are:

```
fibersoft_chat/public/js/fsc_icons.js
fibersoft_chat/public/js/fsc_chat_studio.js
fibersoft_chat/public/js/fsc_chat_forms.js          (new in 3.1)
fibersoft_chat/public/css/fsc_studio.css
fibersoft_chat/public/css/fsc_fonts.css
fibersoft_chat/public/fonts/*.woff2               (28 font files)
fibersoft_chat/fibertalk/workspace/fibertalk/   (replaces workspace/chat/)
```

<details><summary>Version 2.0 notes</summary>

- Branding settings: logo, app name, accent colour, launcher position.
- Navigation rail with Chats, Mentions, Starred, Scheduled, Archived and Insights.
- Scheduled messages, reminders, message-to-task, labels, quick replies, formatting toolbar, quick switcher (Ctrl+Alt+K), broadcast, export chat, insights.

</details>

## Features

**Chats**
- One-to-one chats, groups and announcement groups (only admins can send).
- "Message yourself" for notes.
- Live delivery: a message appears instantly for everyone in the chat.
- Ticks:
  - ✓ sent
  - ✓✓ delivered
  - blue ✓✓ read
- Message info shows who read it and who it was delivered to, with times.
- Online status, last seen, and live "typing…" / "recording audio…" indicators.
- Unread counts, @mention badges, and a badge on the navbar icon and the browser tab.

**Messages**
- Text formatting: `*bold*`, `_italic_`, `~strike~`, `` `code` ``. Links are clickable.
- Emoji-only messages are shown large.
- Emoji picker with 1,150+ emoji, search and recently used.
- Reply with a quote; tap the quote to jump to the original message.
- Reactions: one per person, with a quick bar and the full emoji picker.
- Edit (time window set by admin). Press ↑ to edit your last message.
- Delete for me, or delete for everyone (time window; group admins can remove any message).
- Forward to up to 10 chats.
- Star messages and see them in one list.
- Pin up to 3 messages per chat.
- Select several messages to copy, star, forward or delete them together.

**Voice notes**
- Record, pause, cancel and send.
- Live waveform while recording.
- Playback: seek on the waveform; speed 1×, 1.5× or 2×.
- Plays the next unheard voice note automatically.
- A blue microphone shows when the voice note has been played.

**Attachments**
- Photos and videos, documents of any allowed type, and the camera.
- Drag and drop, or paste from the clipboard.
- A preview screen before sending lets you add a caption to each file.
- Upload progress, plus a gallery viewer with next/previous and download.

**ERP documents**
- Share any document you can read (Customer, Sales Order, Invoice, …) as a card that opens it.
- Every form gets a **Send in chat** item in its ⋯ menu.

**Polls**
- Single or multiple choice.
- Live results, voter avatars and a votes breakdown.

**Chat list**
- Search across chats, contacts and message text.
- Filters: All, Unread, Groups, Pinned, Mentions.
- Pin, mute (8 hours, 1 week or always), archive, mark unread, clear and delete chats.

**Groups**
- Name, icon and description.
- Add or remove members, make or dismiss admins, exit the group.
- Members who leave keep the history up to the point they left.

**Disappearing messages**
- Off, 24 hours, 7 days or 90 days.
- Deleted automatically every hour.

**Contact and group info**
- Media, links, documents and voice notes.
- Starred messages, mute and block.

**Profile**
- About text, with quick presets.
- Privacy: last seen and read receipts.
- Enter is send.
- Six wallpapers.
- Sounds and desktop notifications.

**Notifications**
- A sound and an in-app pop-up when the chat window is closed.
- A desktop notification when the tab is in the background.
- Muted chats stay silent.

**Two ways to open it**
- A floating window from the chat launcher.
- A full-screen page at `/app/fibertalk-chat` (version 15) or `/desk/fibertalk-chat` (version 16).

## Who can see the chat icon

*FiberTalk Settings* → **Access** decides who sees chat. Users without access get no icon, no menu item and no API access.

| Setting | Effect |
|---|---|
| Who can use chat | **Everyone** (all active desk users) or **Selected roles only** |
| Show chat to these roles | Used with *Selected roles only* |
| Always hide chat from these roles | Wins over the roles above |
| Always show chat to these users | Overrides all role rules |
| Never show chat to these users | Always hidden |
| Roles that can create groups | Empty means everyone can create groups |

The **Features** tab turns each feature on or off: voice notes, attachments, ERP documents, polls and disappearing messages. It also sets:
- the edit and delete windows
- the maximum file size
- the maximum group size
- blocked file types (exe, bat, js and so on by default)

The **Data** tab can delete messages older than N days.

Privacy: chats and their files are visible only to their members. Files are stored as private files, and only chat members can open them. Administrators and System Managers can see chat records in the desk for audit.

## Install

```bash
cd /cloudclusters/erpnext/frappe-bench
bench get-app https://github.com/mna77/fibersoft_chat
bench --site default install-app fibersoft_chat
bench build --app fibersoft_chat
bench --site default migrate
supervisorctl restart all
```

Open **FiberTalk** from the apps screen, click the chat launcher, or go to `/app/fibertalk-chat` (v15) / `/desk/fibertalk-chat` (v16).

**Requirements**
- **HTTPS:** browsers only allow the microphone and camera on secure (https) sites. On plain http, voice notes and the camera show a clear message, and everything else works.
- **Realtime:** the standard realtime service (socket.io) that comes with your bench must be running. On a production bench it is already behind nginx and supervisor.

## Tests (test sites only)

```bash
bench --site <test-site> execute fibersoft_chat.tests.check.run      # 141 server checks
```

The suite creates three temporary users, exercises every API path as each user (access rules, permissions, messages, files, groups, receipts, polls and purge), and removes everything afterwards.


## Third-party assets

- Icons: based on [Lucide](https://lucide.dev) (ISC licence).
- Fonts: Plus Jakarta Sans, Manrope, DM Sans, Poppins, Nunito, Roboto and Outfit (SIL Open Font License 1.1), bundled locally. A font file is only downloaded when someone picks that font.
