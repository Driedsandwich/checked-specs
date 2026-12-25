# Checked

Checked is about the worry that comes after you leave home: did I lock the door? Did I turn off the stove? It is a Lens for Snap Spectacles (SPECS). You look at the real thing until its ring goes solid and pinch, and a check mark with the time stays on that thing. Near the front door, a small card lists what you checked and when, and points to anything still unchecked. The list is not kept between sessions and the card shows only near the door, so this build has no way to look at it once you are out. This build runs in Lens Studio's preview, where a simple stand-in room (a stove knob, a window latch, a front door and its lock) takes the place of a real home.

It was made for the Devpost hackathon "Learn AR with SPECS": planned with the Devpost Learn skill pack's `plan-lens` skill, then built by a coding agent (Claude Code) in Lens Studio through the Lens Studio MCP, with CLAD (see "How it was built" below for exactly how CLAD was used). The design brief is in [`devpost/design-brief.md`](devpost/design-brief.md).

Video (Lens Studio preview, no glasses): https://youtu.be/tii01-KRRdA

## Open and run in Lens Studio

1. Install Lens Studio 5.23.2 (the version this project was built and tested with).
2. Clone this repository and open `SpecsBaseTemplate.esproj` in Lens Studio. (The project keeps the name of the SPECS Base Template it started from.)
3. Wait until TypeScript compilation succeeds. The Preview panel then shows the stand-in room from the start position, facing the front door.

## What happens

| Step | What you see |
|---|---|
| Look | Each thing on the list has a faint ring. Look at it from within 1.6 m, and after 1.5 s the ring goes solid. |
| Pinch | Pinch while the ring is solid, and a check mark with the current time stays about 5 cm above the thing. A pinch without a long enough look leaves nothing. |
| Near the door | Within about 1.5 m of the front door, a card appears on the wall beside the door (centre about 1.2 m high), listing the checked things with their times in the order they were checked. |
| Still unchecked | An unchecked thing's line shows an empty ring, and an arrow points toward that thing. Checking it updates the card. |
| Leave | When all three are checked, the Leave button under the card brightens. Pressing it shows "Checked 3 of 3" for two seconds and clears the card. Pressing it while still dim shows the real count, for example "Checked 1 of 3". |

## Change the checklist: the AI-facing interface

The Lens reads the whole list from one file:

```
Assets/Checklist/check_points.json
```

```json
{
  "schema": "checked-points/1",
  "look_seconds": 1.5,
  "look_max_distance_m": 1.6,
  "door": { "id": "front_door", "label": "Front door", "position": [0.0, 1.0, -3.0] },
  "points": [
    { "id": "stove",  "label": "Stove",  "kind": "knob",  "position": [-1.2, 0.9, -1.5] },
    { "id": "window", "label": "Window", "kind": "latch", "position": [1.4, 1.2, -1.8] },
    { "id": "lock",   "label": "Lock",   "kind": "lock",  "position": [0.35, 1.0, -2.95] }
  ]
}
```

Nothing about the list is hard-coded. An AI agent or a script can write a new list for another home (for example from a floor plan), and the Lens builds the rings, the marks and the card lines from whatever file is there. Positions are in metres in the preview room. The test `c5-checklist-from-file` checks this: after changing "Stove" to "Hob" and its x position from −1.2 to −1.0 in the file alone, the mark, the card line and the count follow the file; the same test with the old expectations fails on the edited file, as it should.

## Tests (LEAF)

The LEAF scenarios are in `Assets/Tests` and run in the preview (LEAF 3.0.0). Every pinch in them is a real Spectacles Interaction Kit pinch driven by LEAF, and the head is moved and turned to look; no test sets the checked state itself. Run them from the LEAF panel in Lens Studio, or set the `scenarioIds` input of the `CheckedLeafRunner` component (on the `LeafTestRunner` object) to a scenario id; the runner starts it 1.5 s after each preview start.

| Scenario | Criterion | What it checks |
|---|---|---|
| `c1-stove-look-then-pinch` | 1 | Look from within 1.6 m for 1.5 s, then pinch: check mark and time about 5 cm above the knob. A pinch without the look leaves nothing |
| `c2-door-card-in-check-order` | 2 | The card shows within 0.5 s at about 1.5 m from the door, with the checked things in check order, and sits where the visual spec puts it |
| `c3-missing-line-ring-arrow` | 3 | An unchecked line shows an empty ring and an arrow toward the thing; checking it updates the card |
| `c4-leave-all-checked` | 4 | With all three checked, Leave brightens; pressing it shows "Checked 3 of 3" for two seconds and clears the card |
| `c4b-leave-while-dim` | 4 (brief default) | Pressing Leave while dim shows the real count ("Checked 1 of 3") |
| `c5-checklist-from-file` | 5 | The list, the marks and the card follow `check_points.json` (see above) |

All six pass in the Lens Studio 5.23.2 preview, each run on a freshly restarted preview. `demo-full-flow` in the same folder is not a test: it plays the whole flow at a calm human pace (about 47 s) for the video.

## Project structure

| Path | Purpose |
|---|---|
| `devpost/design-brief.md` | Design brief written with the Devpost Learn skill pack's `plan-lens` skill |
| `Assets/Checklist/check_points.json` | The checklist (the AI-facing interface) |
| `Assets/Checked/Scripts/` | `CheckedController` (look, pinch, marks, card, arrow, Leave), `ChecklistData` (reads the checklist), `FlatShapes` (rings, marks, card shapes), `StandInRoom` (the preview's stand-in room) |
| `Assets/Checked/Materials`, `Assets/Checked/PreviewRoom` | Materials for the marks and the stand-in room |
| `Assets/Tests/` | LEAF scenarios, their shared helpers (`CheckedTestKit`), the in-Lens runner (`CheckedLeafRunner`) and the demo scenario |

## How it was built

- **Plan.** The `plan-lens` skill turned the idea into the design brief: one spatial moment, five done criteria, and the JSON checklist as the AI-facing interface.
- **Build.** Claude Code built the Lens through the Lens Studio MCP. In the first build session, CLAD's Specs skills (`lens-studio-router`, `specs-build-experience`, `specs-leaf-write-scenarios`) were read as guides rather than loaded as a plugin. The follow-up session loaded the CLAD plugin, and Claude Code invoked those three skills and two of CLAD's step agents. In that session it applied the design brief's 1.5 m show distance for the card, re-ran all tests one by one on a restarted preview, and wrote the demo scenario.
- **Test.** Every done criterion has a LEAF scenario, and all six pass.

## Next steps on real glasses

The preview shows the logic working. Real SPECS glasses will tell us how reliably the real objects are found from the positions in the file, how the card reads beside a real door, and how comfortable the look-then-pinch rhythm feels when you are about to leave.

## Credits, licenses, and pre-existing work

- Pre-existing work used as is: the Lens Studio SPECS Base Template and the packages it includes (the Spectacles Interaction Kit is used for pinch), and the LEAF package (3.0.0) with its dependency Bitmoji 3D (installed from Lens Studio's Asset Library), used under the terms that apply to Lens Studio and its packages. The materials and shader graphs under `Assets/Checked`, and the box mesh and texture in `Assets/Checked/PreviewRoom`, were created from Lens Studio presets.
- Planning used the `plan-lens` skill from the Devpost Learn skill pack ([challengepost/learn-specs](https://github.com/challengepost/learn-specs), MIT, copyright 2026 Devpost). The skill is not included in this repository; install it from that repository to use it.
- Building used CLAD (`ls-clad` from [lens-studio-devs/ls-extensions](https://github.com/lens-studio-devs/ls-extensions)) and the Lens Studio MCP, with Claude Code as the coding agent.
- Everything in `Assets/Checked/Scripts`, `Assets/Tests` and `Assets/Checklist` was written for this project during the hackathon and is released under the MIT License (see `LICENSE`).
