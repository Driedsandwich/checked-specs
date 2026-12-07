import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, leaveBrightness, near, summaryDuration} from "./CheckedTestKit"

/**
 * Done criterion 4: when all three are checked the Leave button brightens;
 * pressing it shows "Checked 3 of 3" for two seconds and clears the card.
 * Also: the marks stay, and the card only comes back after stepping away
 * from the door and returning (brief defaults).
 */
@component
export class C4LeaveScenario extends Scenario {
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
    const m = pts.length
    for (const p of pts) expect(kit.isChecked(p.id), `${p.id} unchecked at start`).toBe(false)
    const lock = pts.find((p) => p.kind === "lock")
    const others = pts.filter((p) => p !== lock)
    const door = kit.file.door

    // Check everything except the lock, then go to the door: Leave is dim.
    for (const p of others) await kit.lookAndPinch(p.id)
    kit.setHead(kit.doorStand(70), door)
    await waitUntil(() => kit.cardVisible(), 1000, () => "card did not show at the door")
    await sleep(100)
    const dim = leaveBrightness(kit)
    print(`[C4] Leave with ${others.length} of ${m}: edge ${dim.edge.toFixed(2)} label ${dim.label.toFixed(2)} button ${dim.button}`)
    expect(near(dim.edge, 0.35, 0.03) && near(dim.label, 0.35, 0.03), "Leave is dim before everything is checked").toBe(true)

    // Check the lock from beside the door: Leave brightens.
    await kit.lookAndPinch(lock.id)
    expect(kit.cardVisible(), "card stayed up").toBe(true)
    await nextFrame()
    const bright = leaveBrightness(kit)
    print(`[C4] Leave with ${m} of ${m}: edge ${bright.edge.toFixed(2)} label ${bright.label.toFixed(2)} button ${bright.button}`)
    expect(near(bright.edge, 1, 0.01) && near(bright.label, 1, 0.01), "Leave brightens when all are checked").toBe(true)
    expect(bright.button >= 0, "the Leave UIKit button is found").toBe(true)
    expect(near(bright.button, 1, 0.01), "UIKit button at full opacity").toBe(true)

    // Press Leave (a standard SIK pinch on the UIKit button).
    kit.setHead(kit.doorStand(70), door)
    await sleep(200)
    await kit.pressLeave()
    const summary = kit.must("LeaveSummary")
    expect(kit.cardVisible(), "card cleared after Leave").toBe(false)
    expect(summary.isEnabledInHierarchy, "summary shows after Leave").toBe(true)
    const text = (kit.must("LeaveSummaryText").getComponent("Component.Text") as Text).text
    expect(text, "summary text").toBe(`Checked ${m} of ${m}`)
    const sPos = summary.getTransform().getWorldPosition()
    const cPos = kit.must("DoorCard").getTransform().getWorldPosition()
    expect(sPos.distance(cPos) < 1, "summary shows where the card was").toBe(true)
    const shown = await summaryDuration(kit)
    print(`[C4] "${text}" showed for ${shown.toFixed(2)} s`)
    expect(shown >= 1.85 && shown <= 2.25, "summary shows for about two seconds").toBe(true)

    // Still at the door: the card stays cleared. Marks stay on the things.
    await sleep(800)
    expect(kit.cardVisible(), "card stays cleared while standing at the door").toBe(false)
    for (const p of pts) expect(kit.isChecked(p.id), `${p.id} mark stays after Leave`).toBe(true)

    // Step away past the hide distance and come back: the card returns.
    kit.setHead(kit.doorStand(kit.ctrl.cardHideDistanceM * 100 + 40), door)
    await sleep(300)
    expect(kit.cardVisible(), "card hidden while away").toBe(false)
    kit.setHead(kit.doorStand(70), door)
    await waitUntil(() => kit.cardVisible(), 1000, () => "card did not come back after stepping away and back")
  }
}
