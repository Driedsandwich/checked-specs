import {DefaultScenarioManager} from "Leaf.lspkg/Scenarios/scenario/manager/DefaultLeafScenarioManager"
import {ScenarioConfig} from "Leaf.lspkg/Scenarios/scenario/ScenarioConfig"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"

/**
 * Runs registered LEAF scenarios inside the Lens preview. For each scenario it
 * prints a "[LEAF-RUN] START <id>" line and then one "[LEAF-RUN] PASS|FAIL <id>"
 * line, and at the end a "[LEAF-RUN] DONE" line.
 *
 * Why this exists: run_leaf_scenario needs the LEAF plugin panel open, and the
 * rules for this build said not to open, trust or enable Lens Studio plugins.
 * This runner drives the same LEAF DefaultScenarioManager the panel uses.
 *
 * It does nothing unless `scenarioIds` is set, so the Lens never runs tests on
 * its own. Each scenario starts by expecting nothing to be checked, so set
 * `scenarioIds` to one id and restart the preview for each scenario. A
 * comma-separated list (or "all") runs them in one preview start, which only
 * suits scenarios that do not need a fresh state, such as the two tracers.
 */
@component
export class CheckedLeafRunner extends BaseScriptComponent {
  @input
  @hint("Comma-separated scenario ids to run in order, or 'all'. Empty = do nothing.")
  scenarioIds: string = ""

  @input
  @hint('Optional JSON: {"<scenario id>": {"<param>": "<value>"}}')
  parametersJson: string = ""

  @input
  @hint("Seconds to wait after the Lens starts before the first scenario")
  startDelaySec: number = 1.5

  onAwake(): void {
    const ids = this.scenarioIds.trim()
    if (ids.length === 0) return
    const ev = this.createEvent("DelayedCallbackEvent")
    ev.bind(() => {
      this.runAll(ids).catch((e) => print(`[LEAF-RUN] RUNNER ERROR ${e}`))
    })
    ev.reset(this.startDelaySec)
  }

  private async runAll(idList: string): Promise<void> {
    const manager = DefaultScenarioManager.getInstance()
    const ids =
      idList === "all"
        ? manager.listScenarioIds()
        : idList.split(",").map((s) => s.trim()).filter((s) => s.length > 0)
    let params: Record<string, Record<string, string>> = {}
    if (this.parametersJson.trim().length > 0) {
      params = JSON.parse(this.parametersJson)
    }
    let pass = 0
    let fail = 0
    for (const id of ids) {
      const started = getTime()
      print(`[LEAF-RUN] START ${id}`)
      try {
        const args = params[id] ? ScenarioConfig.fromRecord(params[id]) : undefined
        await manager.startScenario(id, args)
        pass++
        print(`[LEAF-RUN] PASS ${id} (${((getTime() - started) * 1000).toFixed(0)} ms)`)
      } catch (e) {
        fail++
        const msg = e instanceof Error ? e.message : String(e)
        print(`[LEAF-RUN] FAIL ${id}: ${msg}`)
      }
      await sleep(500)
    }
    print(`[LEAF-RUN] DONE pass=${pass} fail=${fail} total=${ids.length}`)
  }
}
