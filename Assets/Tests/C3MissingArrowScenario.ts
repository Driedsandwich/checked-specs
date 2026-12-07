import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, near} from "./CheckedTestKit"

/**
 * Done criterion 3: an unchecked item's card line shows an empty ring and an
 * arrow that points toward that thing; while the card is up, a thing that is
 * out of view also gets an arrow at the edge of the view. Checking the thing
 * updates the card.
 */
@component
export class C3MissingArrowScenario extends Scenario {
  async run(): Promise<void> {
    const kit = new CheckedTestKit(this)
    try {
      await this.body(kit)
    } finally {
      kit.release()
    }
  }

  private async body(kit: CheckedTestKit): Promise<void> {
    const pts = kit.file.points
    for (const p of pts) expect(kit.isChecked(p.id), `${p.id} unchecked at start`).toBe(false)
    const lock = pts.find((p) => p.kind === "lock")
    const knob = pts.find((p) => p.kind === "knob")
    const latch = pts.find((p) => p.kind === "latch")
    expect(lock && knob && latch, "file has a knob, a latch and a lock").toBeTruthy()

    // Check only the stove, leave the window and the lock unchecked.
    const tKnob = await kit.lookAndPinch(knob.id)

    // Stand at the door, looking at it.
    const door = kit.file.door
    kit.setHead(kit.doorStand(70), door)
    await waitUntil(() => kit.cardVisible(), 1000, () => "card did not show at the door")
    await sleep(200)

    for (const p of [latch, lock]) {
      const ring = kit.rowPart(p.id, "RowRing")
      expect(ring.isEnabledInHierarchy, `${p.id}: empty ring on its line`).toBe(true)
      expect(near(kit.alphaOf(ring), 0.35, 0.03), `${p.id}: ring at ~35%`).toBe(true)
      expect(kit.rowPart(p.id, "RowCheck").enabled, `${p.id}: no check on its line`).toBe(false)
      expect(kit.rowPart(p.id, "RowTime").isEnabledInHierarchy, `${p.id}: no time on its line`).toBe(false)
      expect(kit.rowPart(p.id, "RowArrow").isEnabledInHierarchy, `${p.id}: arrow on its line`).toBe(true)
      const dot = this.rowArrowDot(kit, p.id, p.pos)
      print(`[C3] ${p.id} row arrow vs direction to the thing (in the card plane): dot ${dot.toFixed(3)}`)
      expect(dot >= 0.9, `${p.id}: line arrow points toward the thing`).toBe(true)
    }
    expect(kit.rowPart(knob.id, "RowArrow").enabled, "checked stove line has no arrow").toBe(false)
    expect(kit.rowText(knob.id, "RowTime").text, "checked stove line keeps its time").toBe(tKnob)

    // The window is behind the user at the door: an arrow at the edge of the view points to it.
    const camInv = kit.head().getInvertedWorldTransform()
    const vWin = camInv.multiplyPoint(kit.toWorld(latch.pos))
    print(`[C3] window in head space ${vWin} (z > 0 = behind)`)
    expect(vWin.z > 0, "setup: the window is out of view").toBe(true)
    const edge = kit.must(`EdgeArrow_${latch.id}`)
    expect(edge.isEnabledInHierarchy, "edge arrow shows for the out-of-view window").toBe(true)
    const ePos = camInv.multiplyPoint(edge.getTransform().getWorldPosition())
    const tanV = Math.tan(kit.camera.fov / 2)
    const tanH = tanV * kit.camera.aspect
    const inView = ePos.z < 0 && Math.abs(ePos.x / -ePos.z) <= tanH && Math.abs(ePos.y / -ePos.z) <= tanV
    expect(inView, "the edge arrow itself is inside the view").toBe(true)
    const eDir = camInv.multiplyDirection(edge.getTransform().getWorldRotation().multiplyVec3(vec3.right()))
    const want = new vec2(vWin.x, vWin.y).normalize()
    const eDot = new vec2(eDir.x, eDir.y).normalize().dot(want)
    print(`[C3] edge arrow direction dot ${eDot.toFixed(3)}`)
    expect(eDot >= 0.9, "edge arrow points toward the window").toBe(true)
    expect(kit.must(`EdgeArrow_${knob.id}`).enabled, "no edge arrow for the checked stove").toBe(false)

    // Check the lock (standing close to the door, so the card stays up) and watch the card update.
    const yBefore = kit.rowY(lock.id)
    const tLock = await kit.lookAndPinch(lock.id)
    print(`[C3] lock checked at ${tLock}; head ${kit.floorDistToDoor(kit.headLocal()).toFixed(0)} cm from the door`)
    expect(kit.cardVisible(), "card stayed up while checking the lock").toBe(true)
    await sleep(100)
    expect(kit.rowPart(lock.id, "RowCheck").isEnabledInHierarchy, "lock line now shows a check").toBe(true)
    expect(kit.rowPart(lock.id, "RowRing").enabled, "lock line: ring gone").toBe(false)
    expect(kit.rowPart(lock.id, "RowArrow").enabled, "lock line: arrow gone").toBe(false)
    expect(kit.rowText(lock.id, "RowTime").text, "lock line shows its time").toBe(tLock)
    expect(kit.rowY(lock.id) < kit.rowY(knob.id), "lock listed after the stove (check order)").toBe(true)
    expect(kit.rowY(lock.id) > kit.rowY(latch.id), "unchecked window listed last").toBe(true)
    print(`[C3] lock line moved from y=${yBefore.toFixed(2)} to y=${kit.rowY(lock.id).toFixed(2)}`)
    expect(kit.must(`EdgeArrow_${lock.id}`).enabled, "no edge arrow for the checked lock").toBe(false)
    expect(kit.rowPart(latch.id, "RowArrow").isEnabledInHierarchy, "window line still has its arrow").toBe(true)
  }

  /** Dot product of a line arrow's direction with the direction to its thing, both in the card's plane. */
  private rowArrowDot(kit: CheckedTestKit, id: string, thingLocal: vec3): number {
    const arrowT = kit.rowPart(id, "RowArrow").getTransform()
    const cardInv = kit.must("DoorCard").getTransform().getInvertedWorldTransform()
    const d = cardInv.multiplyDirection(kit.toWorld(thingLocal).sub(arrowT.getWorldPosition()))
    const planar = new vec2(d.x, d.y)
    expect(planar.length >= 0.2 * d.length, `setup: ${id} is not straight behind the card`).toBe(true)
    const a = cardInv.multiplyDirection(arrowT.getWorldRotation().multiplyVec3(vec3.right()))
    return new vec2(a.x, a.y).normalize().dot(planar.normalize())
  }
}
