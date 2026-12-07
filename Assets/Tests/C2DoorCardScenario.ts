import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, near} from "./CheckedTestKit"

/**
 * Done criterion 2: walking up to the front door shows the summary card beside
 * the door within 0.5 s, listing the checked items with their times in the
 * order they were checked. (Show distance: about 1.5 m, the brief's value;
 * the user chose it with the card centre kept at 1.2 m.)
 *
 * Also checks the card's placement from the visual spec: on the wall right of
 * the door, inner edge ~50 cm from the door centre, centre ~1.2 m high, ~28 cm
 * wide, 3 cm row text, Leave ~4 cm and ~5 cm under the card.
 */
@component
export class C2DoorCardScenario extends Scenario {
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
    expect(pts.length >= 2, "at least two things to check").toBe(true)
    for (const p of pts) expect(kit.isChecked(p.id), `${p.id} unchecked at start`).toBe(false)
    const showCm = kit.ctrl.cardShowDistanceM * 100
    print(`[C2] card show distance ${showCm} cm (floor distance to the door)`)
    expect(near(showCm, 150, 10), "card shows at about 1.5 m").toBe(true)

    // At the start position the card is not shown.
    kit.setHead(new vec3(0, 150, 0), kit.file.door)
    await sleep(300)
    expect(kit.cardVisible(), "card hidden at the start position").toBe(false)

    // Check the first two things in the reverse of file order, so the card has to use check order.
    const first = pts[1]
    const second = pts[0]
    const t1 = await kit.lookAndPinch(first.id)
    const t2 = await kit.lookAndPinch(second.id)
    print(`[C2] checked ${first.id} at ${t1}, then ${second.id} at ${t2}`)
    expect(kit.cardVisible(), "card still hidden away from the door").toBe(false)

    // Walk toward the door at a normal pace and time the card.
    const door = kit.file.door
    kit.setHead(kit.doorStand(220), door)
    await sleep(300)
    expect(kit.cardVisible(), "card hidden 2.2 m from the door").toBe(false)
    let crossT = -1
    let shownT = -1
    let shownEarly = false
    const track = (eye: vec3) => {
      const d = kit.floorDistToDoor(eye)
      if (crossT < 0 && d <= showCm) crossT = getTime()
      if (kit.cardVisible()) {
        if (shownT < 0) shownT = getTime()
        if (crossT < 0) shownEarly = true
      }
    }
    await kit.walk(kit.doorStand(60), door, 1600, track)
    await waitUntil(
      () => {
        track(kit.headLocal())
        return kit.cardVisible()
      },
      1000,
      () => "card never showed",
    )
    const delay = shownT - crossT
    print(`[C2] card shown ${(delay * 1000).toFixed(0)} ms after crossing ${showCm} cm`)
    expect(shownEarly, "card did not show before the show distance").toBe(false)
    expect(crossT > 0 && shownT >= crossT && delay <= 0.5, "card shows within 0.5 s").toBe(true)

    // Rows: checked items with their times, in check order, then unchecked ones.
    const y1 = kit.rowY(first.id)
    const y2 = kit.rowY(second.id)
    expect(y1 > y2, `${first.id} (checked first) is above ${second.id}`).toBe(true)
    for (const p of pts) {
      expect(kit.rowText(p.id, "RowLabel").text, `${p.id} row label from the file`).toBe(p.label)
      if (p.id !== first.id && p.id !== second.id) {
        expect(kit.rowY(p.id) < y2, `unchecked ${p.id} is listed after the checked ones`).toBe(true)
      }
    }
    for (const [p, t] of [
      [first, t1],
      [second, t2],
    ] as [typeof first, string][]) {
      expect(kit.rowPart(p.id, "RowCheck").isEnabledInHierarchy, `${p.id} row shows a check`).toBe(true)
      expect(kit.rowPart(p.id, "RowRing").enabled, `${p.id} row has no empty ring`).toBe(false)
      expect(kit.rowText(p.id, "RowTime").text, `${p.id} row time matches its mark`).toBe(t)
      expect(kit.rowPart(p.id, "RowTime").isEnabledInHierarchy, `${p.id} row time visible`).toBe(true)
    }

    // Placement on the wall beside the door.
    const anchorInv = kit.anchor.getInvertedWorldTransform()
    const cardT = kit.must("DoorCard").getTransform()
    const c = anchorInv.multiplyPoint(cardT.getWorldPosition())
    const panelW = kit.meshWidthCm(kit.must("CardPanel"))
    const innerEdge = c.x - door.x - panelW / 2
    print(`[C2] card centre ${c}; width ${panelW.toFixed(1)} cm; inner edge ${innerEdge.toFixed(1)} cm right of the door centre`)
    expect(near(panelW, 28, 0.5), "card about 28 cm wide").toBe(true)
    expect(near(innerEdge, 50, 1), "card inner edge ~50 cm right of the door centre").toBe(true)
    expect(near(c.y, 120, 1), "card centre ~1.2 m high").toBe(true)
    expect(Math.abs(c.z - door.z) < 1.5, "card flat on the door wall").toBe(true)
    const cardFwd = anchorInv.multiplyDirection(cardT.getWorldRotation().multiplyVec3(vec3.forward())).normalize()
    expect(cardFwd.z > 0.99, "card faces into the room").toBe(true)
    const em = kit.textEmCm(kit.rowText(pts[0].id, "RowLabel"))
    expect(near(em, 3, 0.1), `row text ~3 cm (got ${em.toFixed(2)})`).toBe(true)

    const panelH = this.meshHeightCm(kit.must("CardPanel"))
    const leave = kit.must("LeaveButton")
    const lb = leave.getTransform().getLocalPosition()
    const gap = -lb.y - panelH / 2
    const leaveW = kit.meshWidthCm(kit.must("LeaveEdge"))
    print(`[C2] Leave ${gap.toFixed(1)} cm under the card, ring ${leaveW.toFixed(1)} cm`)
    expect(leave.isEnabledInHierarchy, "Leave button shows with the card").toBe(true)
    expect(near(gap, 5, 0.5), "Leave ~5 cm under the card").toBe(true)
    expect(near(leaveW, 4, 0.6), "Leave about 4 cm").toBe(true)

    // The UIKit button adds no dark fill and no other colour in any state:
    // its fills are clear, and its borders are clear or the card's green.
    const glow = new vec3(0x2f / 255, 0xd2 / 255, 0x7f / 255)
    const scripts = leave.getComponents("Component.ScriptComponent") as any[]
    const btn = scripts.find((s) => s.visual !== undefined && s.onTriggerUp !== undefined)
    expect(btn !== undefined, "Leave is a UIKit button").toBe(true)
    const vis = btn.visual
    const states: [string, any][] = [
      ["fill default", vis.defaultGradient],
      ["fill hovered", vis.hoveredGradient],
      ["fill triggered", vis.triggeredGradient],
      ["border default", vis.borderDefaultGradient],
      ["border hovered", vis.borderHoveredGradient],
      ["border triggered", vis.borderTriggeredGradient],
    ]
    for (const [name, g] of states) {
      for (const stop of [g?.stop0, g?.stop1]) {
        const c: vec4 = stop?.color
        expect(c !== undefined, `Leave ${name} colour readable`).toBe(true)
        const clear = c.w < 0.01
        const green = new vec3(c.x, c.y, c.z).distance(glow) < 0.02
        print(`[C2] Leave ${name}: rgba(${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}, ${c.w.toFixed(2)})`)
        expect(clear || (name.indexOf("border") === 0 && green), `Leave ${name} is clear or green`).toBe(true)
      }
    }
  }

  private meshHeightCm(o: SceneObject): number {
    const rmv = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    return (rmv.mesh.aabbMax.y - rmv.mesh.aabbMin.y) * o.getTransform().getWorldScale().y
  }
}
