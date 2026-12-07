import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, leaveBrightness, near, summaryDuration} from "./CheckedTestKit"

/**
 * Brief default under criterion 4: pressing Leave while it is still dim shows
 * the real count ("Checked 1 of 3") for two seconds and clears the card.
 */
@component
export class C4bLeaveDimScenario extends Scenario {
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
    const knob = pts.find((p) => p.kind === "knob")
    await kit.lookAndPinch(knob.id)

    const door = kit.file.door
    kit.setHead(kit.doorStand(70), door)
    await waitUntil(() => kit.cardVisible(), 1000, () => "card did not show at the door")
    await sleep(100)
    const dim = leaveBrightness(kit)
    expect(near(dim.edge, 0.35, 0.03), "Leave is dim with 1 of 3").toBe(true)

    await kit.pressLeave()
    expect(kit.cardVisible(), "card cleared after Leave").toBe(false)
    const text = (kit.must("LeaveSummaryText").getComponent("Component.Text") as Text).text
    expect(text, "summary shows the real count").toBe(`Checked 1 of ${m}`)
    const shown = await summaryDuration(kit)
    print(`[C4b] "${text}" showed for ${shown.toFixed(2)} s`)
    expect(shown >= 1.85 && shown <= 2.25, "summary shows for about two seconds").toBe(true)
    expect(kit.isChecked(knob.id), "the stove mark stays").toBe(true)
    expect(kit.cardVisible(), "card stays cleared at the door").toBe(false)
  }
}
