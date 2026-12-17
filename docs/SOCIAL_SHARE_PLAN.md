# Plan: share memories to Instagram, Facebook, X and other apps

Status: **steps 1–3 and the privacy text built** (Dec 2026): several photos per memory, the share rules, the Share sheet after saving and from the card menu. Still to do: step 4 (Select mode), the Settings switch, a design-system entry, and checks on real phones. Covers sharing right after adding a memory and from any memory already in the timeline.

## 1. What the platforms allow (this decides the design)

A web app can't put photos *and* a caption into another app's "new post" screen by itself. What each platform allows:

| Platform | Photos | Caption | How |
|---|---|---|---|
| Instagram (feed, story, reel) | ✅ on phones, via the system share sheet (several photos become a carousel) | ❌ Instagram ignores text that other apps send. We **copy the caption first** and the traveller pastes it (one long-press). | `navigator.share({ files })` |
| Facebook | ✅ on phones, via the share sheet | ❌ Facebook's policy forbids pre-filling the post text. Copy and paste, as for Instagram. | share sheet; on desktop `facebook.com/sharer/sharer.php?u=` only works with a link (a published trip page) |
| X | ✅ on phones, via the share sheet (text goes with it) | ✅ on every device through the intent URL (280 characters) | share sheet; on desktop `x.com/intent/tweet?text=&url=` and the photos are downloaded |
| WhatsApp, Telegram, Threads | ✅ via the share sheet | ✅ (`wa.me/?text=`, `t.me/share/url`, Threads intent) | share sheet / intent URL |
| Pinterest, LinkedIn | links only (they need a public image or page address) | — | later, from a published trip page |

**Posting straight from our app** (no paste, no share sheet) needs each platform's API: Instagram only for Business/Creator accounts with app review and photos at a public address, Facebook only for Pages (posting to personal profiles was removed in 2018), and X's API costs money. That means OAuth, server-held tokens and app reviews. **Not in this plan**; noted under Later.

So the feature works like this: the app prepares the photos and caption and hands them to the app the traveller chooses. On a phone that is one tap plus a paste on Instagram and Facebook. On a desktop it is "download photos + copy caption + open the site" (Instagram and Facebook on the web have no way to pre-fill a post).

> The user's example ("4 photos and the caption land on Instagram's new-post page"): the 4 photos do land there. The caption is already on the clipboard and the sheet says "Caption copied — paste it in Instagram".

## 2. A prerequisite: several photos in one memory

Today a memory holds one photo (`memory.mediaKey`, one file input). To share "4 photos + caption" we need to add them together:

- `AddMemory` photo mode: the picker takes `multiple` (up to **10**, Instagram's carousel limit; same `compressToFit` per file). It shows a thumbnail strip with remove buttons, and the first photo's EXIF sets the time and place as today.
- Data: keep one memory per photo (the timeline, stories, publishing, upload queue and `MemoryMedia` all assume that) and add an optional **`groupId`** to `memorySchema` (`types/memory.ts`). All photos added together share `groupId`, caption, day and activity. No new table, no new sync path (`put` as usual). Check the field passes `firestore.rules` and `sanitizedTripSnapshotSchema` (it is harmless to publish).
- Timeline: memories with the same `groupId` render as **one card** with a small grid (2×2, "+3"), so a 4-photo post looks like a post. Deleting the card deletes the group (one Undo).
- No seed or fixture change, so no `SEED_VERSION` bump.

## 3. User experience

### After adding a memory
`navigator.share` only works straight after a tap (the browser's "user activation"), and saving takes a while (compression), so the share can't fire from the Save button. Instead:

1. Save as today → toast "Memory saved".
2. Instead of jumping straight back to the timeline, open the **Share sheet** (below) with the new memory or group, headed "Saved. Share it too?". "Not now" closes it and goes back to the timeline, as today.
3. A setting in Settings → Memories, "Offer to share after adding a memory", on by default, so people who never share can turn it off.

### From an existing memory
- `MemoryCard` menu gets **Share…** (above Delete). It shows for everyone who can view the trip, but only for memories they wrote (co-travellers' photos aren't theirs to post; see the open questions).
- The timeline gets a **Select** mode (checkboxes on cards, then "Share 3"), so photos from different moments can go out as one post. Keyboard: a checkbox per card, no drag.

### The Share sheet (`ResponsiveSheet`: bottom sheet on phones, dialog on desktop)
- Photo strip in order (deselect any; "Up to 10 photos" note). Videos are included where the backend has them; voice notes and text memories share text only.
- **Caption** text area, pre-filled from the memory caption + "📍 Place · Day 2 of 5 Days in Goa". Optional toggles: "Add hashtags" (from the destination: `#Goa #Candolim`) and "Add trip link" (only when the trip is published; uses `/t/:slug`). Shows a counter when X is chosen (280).
- Buttons, in order:
  1. **Share…** (primary on phones): the system sheet with files + text. It lists Instagram, Facebook, X, WhatsApp, etc. as installed. Copies the caption first.
  2. **Instagram**, **Facebook**, **X**, **WhatsApp**: each runs that platform's best route from §1 (share sheet on phones; on desktop, intent URL or download + copy + open the site) and says what happens next in one line ("Caption copied. Paste it when Instagram opens.").
  3. **Download photos** and **Copy caption** as plain fallbacks.
- Feature detection with `navigator.canShare({ files })`; where it isn't supported (Firefox desktop, some desktop Chrome), the phone-only buttons turn into the desktop routes. No user-agent sniffing.
- Offline: works from the device copy of each photo (`getBlob`). A photo that only exists on the server and isn't cached yet is greyed out with "Available when you're back online".

## 4. Code layout

- `src/features/memories/share/`
  - `platforms.ts` (pure): platform list, caption limits, intent URL builders (`xIntent`, `whatsappIntent`, `facebookSharer`, `threadsIntent`), `composeCaption(memory, trip, options)`, `trimFor(platform, text)`.
  - `shareFiles.ts`: loads blobs → `File[]` (names like `goa-day2-1.jpg`, correct MIME), `canShareFiles`, `copyText`, `downloadFiles` (one `<a download>` per file; no zip dependency). Builds the files **before** the tap so the share call runs inside the click.
  - `ShareMemorySheet.tsx`, `useShareTargets.ts`.
- Reuse `lib/share.ts` for the link-only case (extend it rather than adding a second helper).
- Docs: a `ShareMemorySheet.docs.tsx` for `/_design` if it ends up in `src/components`; otherwise a pattern page entry "Sharing out".
- No new dependencies, no new hosts in the CSP (opening `x.com` or `wa.me` is a navigation, not a fetch).

## 5. Privacy and copy
- Nothing is sent by the app itself: files go to the app the traveller picks. Stored photos are already re-encoded without EXIF (`compressImage`), so shared files carry no GPS. A test keeps it that way.
- The caption never includes notes, booking details or coordinates; "📍 place name" only when the memory has one and `stripLocationOnPublic` is off.
- `/privacy`: add one sentence ("When you share a memory, its photos and caption go to the app you choose; we don't post for you.") and extend `legal.test.tsx`.
- Copy stays plain: "Share", "Caption copied", "Download photos". No claim that something "was posted" (we can't know).

## 6. Tests
- Unit: `platforms.test.ts` (URL encoding, 280 limit, hashtags, place hidden when private), `shareFiles.test.ts` (file names/types, canShare fallbacks).
- Component: sheet with mocked `navigator.share`/`canShare`/`clipboard`: Instagram path copies first, then shares N files; desktop path downloads + opens the intent; offline greying; group delete with Undo.
- Multi-photo `AddMemory` (10 cap, shared caption/groupId, EXIF from first).
- e2e at 390 / 820 / 1440: add 4 photos → share sheet opens → stubbed `navigator.share` receives 4 files and the caption is on the clipboard; desktop shows the download route.
- By hand before release: Android Chrome → Instagram carousel, iPhone Safari (installed PWA and browser) → Instagram, Facebook, X, WhatsApp.

## 7. Order of work
1. Multi-photo memories (`groupId`, picker, grouped card, group delete).
2. Pure share logic + tests.
3. Share sheet from the card menu and the post-save step.
4. Select mode in the timeline.
5. Settings toggle, privacy text, design-system entry, CLAUDE.md notes, e2e + device checks.

## Later (not in this plan)
- Direct posting through platform APIs (Instagram Graph API for Business/Creator accounts, Facebook Pages, X API): needs a Vercel function holding OAuth tokens, app reviews and costs.
- Share an app **Story** as an Instagram/Facebook story (render slides to images or a short video first).
- Pinterest/LinkedIn from a published trip page.

## Open questions
1. Can travellers share photos a co-traveller added, or only their own? (Plan: only their own.)
2. Offer to share after every memory, or only after photo memories? (Plan: photos and videos only.)
3. Default hashtags on or off? (Plan: off.)
