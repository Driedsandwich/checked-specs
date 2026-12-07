import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, clock, near} from "./CheckedTestKit"

const LINE_RGB = new vec3(0x6c / 255, 0xf2 / 255, 0xa6 / 255) // #6CF2A6

/**
 * Done criterion 1: looking at the stove knob from within the file's distance
 * for the file's look time and pinching leaves a check mark and the current
 * time about 5 cm above the knob. Pinching without looking long enough leaves
 * nothing.
 *
 * Every pinch here is a real SIK pinch through LEAF, and the head is moved and
 * turned to look; the test never sets the checked state itself.
 */
@component
export class C1StoveLookPinchScenario extends Scenario {
  async run(): Promise<void> {
    const kit = new CheckedTestKit(this)
    try {
      await this.body(kit)
    } finally {
      kit.release()
    }
  }

  private async body(kit: CheckedTestKit): Promise<void> {
    const knob = kit.file.points.find((p) => p.kind === "knob")
    expect(knob !== undefined, "the checklist has a stove knob (kind knob)").toBe(true)
    const id = knob.id
    const pos = kit.itemLocal(id)
    const lookMs = kit.file.lookSeconds * 1000
    const maxCm = kit.file.lookMaxDistanceCm
    print(`[C1] knob "${id}" at ${pos}; file look rule ${kit.file.lookSeconds}s within ${maxCm / 100}m`)

    expect(pos.distance(knob.pos) < 0.5, "the knob's mark anchor is at the file position").toBe(true)
    expect(kit.isChecked(id), "nothing is checked at the start").toBe(false)

    // The unchecked thing carries a thin ring in the same green at about 35%.
    kit.setHead(kit.standPoint(pos, 120), pos.add(new vec3(200, 0, 0)))
    await sleep(300)
    const ring = kit.must(`LookRing_${id}`)
    expect(ring.isEnabledInHierarchy, "unchecked: thin ring shows").toBe(true)
    expect(near(kit.ringAlpha(id), 0.35, 0.03), `unchecked ring at ~35% (got ${kit.ringAlpha(id)})`).toBe(true)
    const rgbDim = this.rgb(kit, ring)
    expect(rgbDim.distance(LINE_RGB) < 0.01, "ring colour is #6CF2A6").toBe(true)

    // A. Pinch while looking elsewhere: nothing.
    await kit.pinch(id)
    expect(kit.isChecked(id), "A: pinch without looking leaves no mark").toBe(false)
    expect(kit.rowPart(id, "RowCheck").enabled, "A: no check on the card line").toBe(false)

    // B. Look too briefly (well under the look time), then pinch: nothing.
    const shortMs = Math.min(600, lookMs * 0.4)
    kit.setHead(kit.standPoint(pos, 120), pos)
    const startB = getTime()
    await sleep(shortMs)
    expect(near(kit.ringAlpha(id), 0.35, 0.03), "B: ring still faint before the look time").toBe(true)
    await kit.pinch(id)
    const lookedB = (getTime() - startB) * 1000
    expect(lookedB < lookMs, `B: the whole short look incl. pinch stayed under ${lookMs} ms (was ${lookedB.toFixed(0)})`).toBe(true)
    expect(kit.isChecked(id), "B: pinch after a short look leaves no mark").toBe(false)

    // C. Look long enough but from too far away, then pinch: nothing.
    kit.setHead(kit.standPoint(pos, maxCm + 40), pos)
    await sleep(lookMs + 500)
    expect(near(kit.ringAlpha(id), 0.35, 0.03), "C: ring stays faint when too far").toBe(true)
    await kit.pinch(id)
    expect(kit.isChecked(id), "C: pinch after looking from too far leaves no mark").toBe(false)

    // D. Two short looks broken by a look-away: the look timer restarts, nothing.
    const part = lookMs * 0.65
    kit.setHead(kit.standPoint(pos, 120), pos)
    await sleep(part)
    kit.setHead(kit.standPoint(pos, 120), pos.add(new vec3(0, 0, 200)))
    await sleep(250)
    kit.setHead(kit.standPoint(pos, 120), pos)
    const startD = getTime()
    await sleep(part)
    await kit.pinch(id)
    const lookedD = (getTime() - startD) * 1000
    expect(lookedD < lookMs, `D: second look stayed under ${lookMs} ms (was ${lookedD.toFixed(0)})`).toBe(true)
    expect(kit.isChecked(id), "D: look time does not add up across a look-away").toBe(false)

    // E. Look from within range for longer than the look time: ring goes solid, pinch counts.
    kit.setHead(kit.standPoint(pos, 120), kit.standPoint(pos, 120).add(new vec3(0, 0, -100)))
    await sleep(200) // look away first so the timer starts from zero
    kit.setHead(kit.standPoint(pos, 120), pos)
    await sleep(lookMs + 300)
    expect(near(kit.ringAlpha(id), 1, 0.01), `E: ring solid after the look time (got ${kit.ringAlpha(id)})`).toBe(true)
    expect(this.rgb(kit, ring).distance(LINE_RGB) < 0.01, "E: solid ring keeps the same green").toBe(true)
    const before = clock(new Date())
    await kit.pinch(id)
    const after = clock(new Date())
    expect(kit.isChecked(id), "E: look + pinch leaves the mark").toBe(true)

    const t = kit.markTime(id)
    expect(/^\d{1,2}:\d{2}$/.test(t), `E: time reads h:mm (got "${t}")`).toBe(true)
    expect(t === before || t === after, `E: time "${t}" is the device clock (${before})`).toBe(true)

    const anchorInv = kit.anchor.getInvertedWorldTransform()
    const mark = kit.must(`Mark_${id}`)
    const markLocal = anchorInv.multiplyPoint(mark.getTransform().getWorldPosition())
    const offset = markLocal.sub(pos)
    print(`[C1] mark offset from knob = ${offset}`)
    expect(near(offset.y, 5, 0.5) && Math.abs(offset.x) < 0.5 && Math.abs(offset.z) < 0.5, "E: mark sits ~5 cm above the knob").toBe(true)

    const checkW = kit.meshWidthCm(kit.must(`MarkCheck_${id}`))
    print(`[C1] mark check width = ${checkW.toFixed(2)} cm`)
    expect(near(checkW, 2, 0.5), "E: check mark is about 2 cm").toBe(true)
    const em = kit.textEmCm(kit.must(`MarkTime_${id}`).getComponent("Component.Text") as Text)
    expect(near(em, 2, 0.1), `E: time text about 2 cm (got ${em.toFixed(2)})`).toBe(true)

    // The mark faces the user. kit.head() re-applies the driven pose before the
    // camera is read, so this is the head the test is looking from.
    await sleep(100)
    const headW = kit.head().getWorldPosition()
    const toHead = headW.sub(mark.getTransform().getWorldPosition()).normalize()
    const markFwd = mark.getTransform().getWorldRotation().multiplyVec3(vec3.forward())
    expect(markFwd.dot(toHead) > 0.95, "E: mark faces the head").toBe(true)

    // It stays after looking away and walking off.
    kit.setHead(new vec3(0, 150, 0), new vec3(0, 150, -100))
    await sleep(500)
    expect(kit.isChecked(id), "E: mark stays after looking away").toBe(true)
    expect(kit.markTime(id), "E: time unchanged").toBe(t)
  }

  private rgb(kit: CheckedTestKit, o: SceneObject): vec3 {
    const c = (o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual).mainPass.baseColor
    return new vec3(c.x, c.y, c.z)
  }
}
