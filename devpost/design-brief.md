---
status: approved
---

# Design brief: Checked

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

Checked is for people who leave home and then worry whether they locked the door or turned off the stove, so they go back to check, sometimes more than once. When you actually look at the real thing and pinch, a small time stamp stays on it, and at the front door you see one short summary of what you checked and when. It gives proof that you looked, not a to-do list. It makes no medical or therapy claims.

## The one spatial moment
I'm about to leave. I walk past the stove, look at the knob for a moment and pinch: a small green check and "8:01" stay just above the knob. I do the same at the window latch and the door lock. As I come up to the front door, a small card on the wall beside it shows "Stove 8:01, Window 8:02, Lock 8:03", all checked. If something is missing, that line shows only an empty ring and a thin arrow points toward the thing I skipped.

## Why it belongs on glasses
- Uses: **draws in the world** (marks on the real things and the card by the door) and **shares your view** (a check only counts if I was looking at the thing, close enough, for long enough).
- Why it's better than the phone or laptop version: a phone checklist can be ticked without looking at anything. Here a check only counts if you actually looked at the real thing, and the proof stays on the thing itself and at the door.

## Product or overlay
- Type: overlay on a real home.
- What the real version would sense: nothing is recognised. The Lens only uses where your head is and which way it faces, compared with the positions in the checklist file. You mark each thing by looking at it and pinching.
- Stand-in for the preview: a simple virtual room with a stove with knobs, a window with a latch, and a front door with a lock, at real size and at the positions in the checklist file. Keep the room in its own clearly named group (for example `PreviewRoom (stand-in)`) so it's obvious it's only there for the preview. Real-size defaults: door 90 x 200 cm with its centre at the file's door position, stove about 60 cm wide and 90 cm tall, window about 100 x 120 cm (default). The door's wall faces the start position (default). Place each object so its checklist point sits on its front face, and move the object with its point if the file changes (default). Use light or mid-tone colours, never black (default).

## The checklist file (the AI-facing interface)
- The checklist is already in the project at `Assets/Checklist/check_points.json`: the front door and three things to check (stove knob, window latch, door lock), each with an id, a label and a position in the preview room, plus how long (`look_seconds`: 1.5) and how close (`look_max_distance_m`: 1.6) I must look before a check counts.
- This file is the AI-facing interface. An AI agent or a script can write a new checklist from a floor plan, and the Lens loads whatever list is there. No item name, position, count or look rule is hard-coded in scripts.
- Units: the file is in metres (x right, y up, z toward the start position). Lens Studio's world is in centimetres, so multiply by 100.
- The card, the marks and the "Checked N of M" count follow the list in the file.
- The stand-in room builds one object per item from its `kind` (knob: stove, latch: window, lock: door lock), placed at the item's position. An item with any other kind gets a plain small block (default).

## Visual direction
- Chosen from four mockups: a small calm-green summary card on the wall beside the front door, listing each item with a check mark and the time it was checked, and one "Leave" button under it. Small check marks with times also stay on the real things, as a secondary cue.
- The display is additive, so use light green marks and text on a faint, mostly transparent panel. No dark backgrounds (default).

## Where things live
- Where the user is looking during the main task: at each real thing while checking it (knob about 0.9 m high, latch about 1.2 m, lock about 1.0 m), then at the lock side of the front door.
- Check mark and time: about 5 cm above each checklist point, facing the user. About 6 cm wide with text about 2.5 cm tall (default).
- Faint ring: around the checklist point, about 10 cm across (default).
- Summary card: on the wall just past the door frame on the right of the door as you face it (the lock side in the shipped list). It is placed from the file's `door` entry: inner edge about 50 cm right of the door centre (for the 90 cm default door), centre about 1.2 m high (plan-lens adjustment: the learner said "at eye level"; see Risks). About 28 cm wide, about 16 cm tall (default). It lies flat on the wall. Nothing floats in front of my face.
- Leave button: about 4 cm, just under the card.
- Missing-item arrow: a thin arrow beside each missing line on the card, pointing toward that object (about 4 cm long, same green) (default).

## Hands and input
- Check an item: one standard pinch (SIK) on the object I'm looking at. It only counts if I've looked at it from within 1.6 m for about 1.5 s; both values come from the checklist file. "Looking at" means the point is within about 10° of the centre of my view, judged by head direction (default). The pinch hit area is an invisible sphere about 15 cm across centred on the point, larger than the small knob, latch or lock (default). In the preview, clicking the object is the pinch.
- Leave: one UI Kit button, about 4 cm, under the card.
- No custom gestures, no hand poses, no voice.
- Targets are big and highlight when aimed at.

## When things show
- Before checking: nothing on the object. A faint ring shows while I look at an unchecked object from within 1.6 m. It turns solid once I've looked for 1.5 s, so I know a pinch will count, and the look timer restarts if I look away or step back past 1.6 m (default).
- After a check: the small green check and the time (h:mm from the device clock, for example "8:01") stay on the object for the rest of the session. Pinching an already-checked item again refreshes its time and moves its line to the end of the card (default).
- Summary card: shows within 0.5 s when I come within about 1.5 m of the front door, measured along the floor (plan-lens adjustment: the learner said "about a metre"; see Risks). It lists checked items with their times in the order they were checked, then unchecked items in file order (default). It hides when I step back past about 1.8 m, so it doesn't flicker at the edge (default).
- Leave button: dim until every item is checked, then it brightens. Pressing it shows "Checked 3 of 3" for two seconds and clears the card. Pressing it while dim shows "Checked 2 of 3" (or the real count) for two seconds and clears the card (default). The marks on the objects stay. The card comes back only after I step away from the door and return (default).
- If something needs attention out of view: the thin arrow on its card line points toward the skipped thing. No sound.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Looking at the stove knob from within 1.6 m for 1.5 s and pinching leaves a check mark and the current time about 5 cm above the knob. Pinching without looking long enough leaves nothing.
2. Walking (WASD) to within about 1.5 m of the front door shows the summary card beside the door within 0.5 s, listing the checked items with their times in the order they were checked.
3. If an item is unchecked, its line shows an empty ring and an arrow points toward that object. Checking it updates the card.
4. When all three are checked, the Leave button brightens. Pressing it shows "Checked 3 of 3" for two seconds and clears the card.
5. The checklist (three items and the door) loads from `Assets/Checklist/check_points.json`: changing a label (for example "Stove" to "Hob") or a position in the file and restarting the preview changes that item's mark and card line, with no script edited.

## Out of scope
- Recognising the real stove, window or lock. I mark them by looking and pinching.
- Remembering checks between sessions. The demo stays within one session.
- Turning a floor plan into a checklist file. An AI agent or a script does that outside the Lens; the Lens only loads the file.
- Medical or therapy claims.
- Custom gestures, hand poses and voice.

## Risks and open questions
- Feel unproven: whether gaze-and-pinch is reliable in a real hallway, and whether green marks read on real objects in daylight.
- Remembering checks between sessions can't be shown in the preview. The demo stays within one session.
- Card placement, changed by plan-lens: the learner chose a card at eye level that appears within about 1 m of the door. At 1 m the door alone (90 cm) is wider than the glasses' narrow view (about 32° wide, under 60 cm at 1 m). So a card to the right of the door at eye level sits outside the view while you look at the lock or handle. The brief lowers the card to just above the lock, against the lock-side frame, and shows it from about 1.5 m, where the lock and the card fit in one glance. To go back to the original, set the card centre to eye level (about 1.6 m) and the show distance to 1 m in criterion 2.
- Even after the move, if you look at the middle of the door from close up, the card can sit at the edge of the view. Only real glasses can tell whether that matters (feel unproven).
- Open for the build: whether LEAF can hold the preview camera on a point for 1.5 s. If it can't, the look part of criterion 1 needs a manual check in the preview, and the report should say so.
- Open for the build: how the Lens reads the JSON file at runtime is left to CLAD, as long as criterion 5 holds.
- Defaults the learner didn't choose: the 10° "looking at" tolerance, the 15 cm pinch hit area, the ring turning solid at 1.5 s, the order of unchecked lines, what Leave does at 2 of 3, what happens after Leave, re-pinching a checked item, and the 1.8 m hide distance.
- Pre-existing work to disclose: the SPECS Base Template, Spectacles Interaction Kit and UI Kit, and the plan-lens skill from the Devpost Learn skill pack.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
