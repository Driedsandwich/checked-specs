import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObject, findSceneObjects, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {CheckedTestKit, near} from "./CheckedTestKit"

/**
 * Done criterion 5: the checklist loads from Assets/Checklist/check_points.json.
 *
 * The expected label, position (metres) and item count are scenario
 * parameters, not read from the file, so the test can tell whether the Lens
 * really follows the file: edit the file (for example Stove -> Hob, x -1.2 ->
 * -1.0), restart the preview, and run with matching parameters. With the old
 * parameters on an edited file, this scenario must fail.
 */
@component
export class C5FileDrivenScenario extends Scenario {
  async run(config?: ScenarioConfig): Promise<void> {
    const kit = new CheckedTestKit(this)
    try {
      await this.body(kit, config)
    } finally {
      kit.release()
    }
  }

  private async body(kit: CheckedTestKit, config?: ScenarioConfig): Promise<void> {
    const id = config?.get("itemId") ?? "stove"
    const label = config?.get("expectLabel") ?? "Stove"
    const posM = (config?.get("expectPosition") ?? "-1.2,0.9,-1.5").split(",").map((s) => Number(s.trim()))
    const count = Number(config?.get("expectCount") ?? "3")
    const want = new vec3(posM[0] * 100, posM[1] * 100, posM[2] * 100)
    print(`[C5] expecting ${id}: "${label}" at ${want} cm, ${count} items`)

    const anchorInv = kit.anchor.getInvertedWorldTransform()
    const local = (o: SceneObject) => anchorInv.multiplyPoint(o.getTransform().getWorldPosition())

    // The Lens's item and the stand-in object both sit at the expected position.
    const item = local(kit.must(`Item_${id}`))
    print(`[C5] Item_${id} at ${item}`)
    expect(item.distance(want) < 0.5, `Item_${id} at the expected position`).toBe(true)
    const standIn = findSceneObject((o) => (o.name.indexOf(`StandIn_${id} (`) === 0 ? o : undefined))
    expect(standIn !== undefined, `stand-in for ${id} exists`).toBe(true)
    expect(local(standIn).distance(want) < 0.5, `stand-in ${standIn.name} moved with the point`).toBe(true)

    // The card follows the list: one line per item, with the file's label.
    const rows = findSceneObjects((o) => (o.name.indexOf("CardRow_") === 0 ? o : undefined))
    expect(rows.length, "one card line per item").toBe(count)
    expect(kit.rowText(id, "RowLabel").text, "card line label").toBe(label)

    // Look and pinch it where it now is: the mark appears 5 cm above that point.
    const t = await kit.lookAndPinch(id, want)
    const mark = local(kit.must(`Mark_${id}`))
    print(`[C5] mark at ${mark}`)
    expect(near(mark.y - want.y, 5, 0.5) && Math.abs(mark.x - want.x) < 0.5 && Math.abs(mark.z - want.z) < 0.5, "mark 5 cm above the point").toBe(true)

    // At the door the line shows the new label with its time, and the count uses the file's item count.
    kit.setHead(kit.doorStand(70), kit.file.door)
    await waitUntil(() => kit.cardVisible(), 1000, () => "card did not show at the door")
    expect(kit.rowText(id, "RowLabel").text, "card line label at the door").toBe(label)
    expect(kit.rowText(id, "RowTime").text, "card line time").toBe(t)
    await kit.pressLeave()
    const text = (kit.must("LeaveSummaryText").getComponent("Component.Text") as Text).text
    expect(text, "count follows the file").toBe(`Checked 1 of ${count}`)
  }
}
