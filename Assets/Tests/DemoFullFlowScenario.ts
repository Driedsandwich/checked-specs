import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, EYE_HEIGHT_CM, leaveBrightness} from "./CheckedTestKit"

/**
 * DEMO, NOT A TEST. "demo-full-flow" plays the whole Checked flow in the Lens
 * Studio preview at a calm human pace, for a screen recording (about 47 s):
 * start view; turn to the stove knob and look until its ring goes solid, pinch;
 * the same for the window latch; walk toward the front door with the lock still
 * unchecked, so the card shows its empty ring and the arrow toward the lock;
 * turn to the lock, look, pinch; the card updates and Leave brightens; press
 * Leave; hold on "Checked 3 of 3" until it goes.
 *
 * The head stays at standing eye height (150 cm) and every move is eased, so
 * the card and the marks stay readable. It checks things only through look +
 * pinch, like the tests, and its few expects only confirm that each visible
 * step happened. It needs a freshly started preview (nothing checked yet).
 * Each beat prints a "[DEMO] <seconds> s <beat>" line for the video edit.
 *
 * LEAF draws its own debug line across the top of the preview
 * ("LeafDebugUICamera"); the demo turns that object off when it starts, so the
 * recording is clean from the "start view" beat on.
 */
@component
export class DemoFullFlowScenario extends Scenario {
  private static readonly START_HOLD_MS = 3500
  /** Pause after each visible change. */
  private static readonly PAUSE_MS = 1500
  /** Pause after the ring goes solid (a visible change), before pinching. */
  private static readonly SETTLE_MS = 1500
  /** Time to read the card. */
  private static readonly READ_MS = 4000
  /** Hold at the very end, after the summary has gone. */
  private static readonly END_MS = 2000
  private static readonly TURN_MS = 1500
  private static readonly TO_STOVE_MS = 3000
  private static readonly TO_WINDOW_MS = 3500
  private static readonly TO_DOOR_MS = 4500
  /** Floor distance from the door where the walk stops (card shows within 150 cm). */
  private static readonly DOOR_STOP_CM = 120

  private eye = new vec3(0, EYE_HEIGHT_CM, 0)
  private target = new vec3(0, EYE_HEIGHT_CM, -100)
  private t0 = 0

  async run(): Promise<void> {
    const kit = new CheckedTestKit(this)
    this.t0 = getTime()
    try {
      await this.body(kit)
    } finally {
      kit.release()
    }
  }

  private async body(kit: CheckedTestKit): Promise<void> {
    const D = DemoFullFlowScenario
    const pts = kit.file.points
    const m = pts.length
    for (const p of pts) expect(kit.isChecked(p.id), `${p.id} unchecked at start (fresh preview)`).toBe(false)
    const knob = pts.find((p) => p.kind === "knob")
    const latch = pts.find((p) => p.kind === "latch")
    const lock = pts.find((p) => p.kind === "lock")
    expect(knob && latch && lock, "file has a knob, a latch and a lock").toBeTruthy()
    const door = kit.file.door
    const doorLook = new vec3(door.x, 120, door.z)

    // LEAF's on-screen debug line would sit across the top of the recording.
    const leafOverlay = findSceneObjectByName("LeafDebugUICamera")
    if (leafOverlay) leafOverlay.enabled = false

    // 1. Start view: standing at the start, looking into the room toward the door.
    this.pose(kit, new vec3(0, EYE_HEIGHT_CM, 0), new vec3(door.x, EYE_HEIGHT_CM - 15, door.z))
    this.beat(`start view (LEAF debug line ${leafOverlay ? "hidden" : "not found"})`)
    await sleep(D.START_HOLD_MS)

    // 2. Stove knob: step closer and turn to it, look until the ring is solid, pinch.
    const knobPos = kit.itemLocal(knob.id)
    await this.glide(kit, kit.standPoint(knobPos, 120), knobPos, D.TO_STOVE_MS)
    await this.lookThenPinch(kit, knob.id)

    // 3. Window latch: the same.
    const latchPos = kit.itemLocal(latch.id)
    await this.glide(kit, kit.standPoint(latchPos, 120), latchPos, D.TO_WINDOW_MS)
    await this.lookThenPinch(kit, latch.id)

    // 4. Turn to the front door and walk toward it, the lock still unchecked.
    await this.glide(kit, this.eye, doorLook, D.TURN_MS)
    this.beat("walk toward the door")
    let cardSeen = false
    await this.glide(kit, kit.doorStand(D.DOOR_STOP_CM), doorLook, D.TO_DOOR_MS, () => {
      if (!cardSeen && kit.cardVisible()) {
        cardSeen = true
        this.beat(`card shows at ${kit.floorDistToDoor(this.eye).toFixed(0)} cm from the door`)
      }
    })
    await waitUntil(() => kit.cardVisible(), 1000, () => "card did not show at the door")
    expect(kit.rowPart(lock.id, "RowRing").isEnabledInHierarchy, "lock line shows the empty ring").toBe(true)
    expect(kit.rowPart(lock.id, "RowArrow").isEnabledInHierarchy, "lock line shows the arrow").toBe(true)
    expect(leaveBrightness(kit).button < 0.9, "Leave is dim while the lock is unchecked").toBe(true)
    await sleep(D.PAUSE_MS)

    // Look at the card so it can be read.
    const toLocal = kit.anchor.getInvertedWorldTransform()
    const cardPos = toLocal.multiplyPoint(kit.must("DoorCard").getTransform().getWorldPosition())
    await this.glide(kit, this.eye, cardPos, D.TURN_MS)
    this.beat("reading the card: lock line has the empty ring and the arrow")
    await sleep(D.READ_MS)

    // 5. Turn to the lock, look, pinch.
    const lockPos = kit.itemLocal(lock.id)
    await this.glide(kit, this.eye, lockPos, D.TURN_MS)
    await this.lookThenPinch(kit, lock.id)
    expect(kit.cardVisible(), "card stayed up while checking the lock").toBe(true)

    // 6. Back to the card: it lists the lock with its time and Leave is bright.
    const leavePos = toLocal.multiplyPoint(kit.must("LeaveButton").getTransform().getWorldPosition())
    await this.glide(kit, this.eye, vec3.lerp(cardPos, leavePos, 0.5), D.TURN_MS)
    expect(kit.rowPart(lock.id, "RowCheck").isEnabledInHierarchy, "lock line now shows a check").toBe(true)
    const bright = leaveBrightness(kit).button
    expect(bright >= 0.99, `Leave brightened (opacity ${bright.toFixed(2)})`).toBe(true)
    this.beat("card updated, Leave bright")
    await sleep(D.READ_MS)

    // 7. Press Leave and hold on the summary until it goes.
    await kit.pressLeave()
    const summary = kit.must("LeaveSummary")
    expect(summary.isEnabledInHierarchy, "summary shows after Leave").toBe(true)
    const text = (kit.must("LeaveSummaryText").getComponent("Component.Text") as Text).text
    expect(text, "summary text").toBe(`Checked ${m} of ${m}`)
    this.beat(`Leave pressed: "${text}"`)
    await waitUntil(() => !summary.enabled, 4000, () => "summary never went away")
    this.beat("summary gone")
    await sleep(D.END_MS)
    this.beat("end")
  }

  /** Hold the look on a thing until its ring goes solid, then pinch and pause. */
  private async lookThenPinch(kit: CheckedTestKit, id: string): Promise<void> {
    await waitUntil(() => kit.ringAlpha(id) > 0.95, 4000, () => `${id} ring never went solid`)
    this.beat(`${id} ring solid`)
    await sleep(DemoFullFlowScenario.SETTLE_MS)
    await kit.pinch(id)
    expect(kit.isChecked(id), `${id} checked after the pinch`).toBe(true)
    this.beat(`${id} pinched, mark shows ${kit.markTime(id)}`)
    await sleep(DemoFullFlowScenario.PAUSE_MS)
  }

  /** Move the eye and turn the look together over `ms`, eased in and out. */
  private async glide(kit: CheckedTestKit, eyeTo: vec3, targetTo: vec3, ms: number, onFrame?: () => void): Promise<void> {
    const eyeFrom = this.eye
    const targetFrom = this.target
    const start = getTime()
    while (true) {
      const k = Math.min(1, ((getTime() - start) * 1000) / ms)
      const s = k * k * (3 - 2 * k)
      this.pose(kit, vec3.lerp(eyeFrom, eyeTo, s), vec3.lerp(targetFrom, targetTo, s))
      if (onFrame) onFrame()
      if (k >= 1) break
      await nextFrame()
    }
  }

  private pose(kit: CheckedTestKit, eye: vec3, target: vec3): void {
    this.eye = eye
    this.target = target
    kit.setHead(eye, target)
  }

  private beat(what: string): void {
    print(`[DEMO] ${(getTime() - this.t0).toFixed(1)} s ${what}`)
  }
}
