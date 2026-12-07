import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"

/**
 * Control scenario: it must FAIL. It proves that a failing expect() comes back
 * from the LEAF scenario manager (run through CheckedLeafRunner) as a failure.
 * Not part of the done criteria.
 */
@component
export class TracerFailScenario extends Scenario {
  async run(): Promise<void> {
    expect(1, "control: this assertion is meant to fail").toBe(2)
  }
}
