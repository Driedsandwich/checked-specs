import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {C1StoveLookPinchScenario} from "./C1StoveLookPinchScenario"
import {C2DoorCardScenario} from "./C2DoorCardScenario"
import {C3MissingArrowScenario} from "./C3MissingArrowScenario"
import {C4bLeaveDimScenario} from "./C4bLeaveDimScenario"
import {C4LeaveScenario} from "./C4LeaveScenario"
import {C5FileDrivenScenario} from "./C5FileDrivenScenario"
import {DemoFullFlowScenario} from "./DemoFullFlowScenario"
import {TracerFailScenario} from "./TracerFailScenario"
import {TracerHeadScenario} from "./TracerHeadScenario"

/**
 * LEAF scenario index for Checked. One scenario per done criterion in
 * devpost/design-brief.md (c4b covers the brief's "Leave while dim" default).
 * Each done-criterion scenario (c1 to c5 and c4b) expects a freshly started
 * preview (nothing checked yet). The two tracer scenarios are the harness
 * checks: one must fail, one probes holding the preview head. They do not need
 * a fresh preview. The last entry, "demo-full-flow", is a demo for a screen
 * recording, not a test (about 45 s, needs a fresh preview); it is not one of
 * the done criteria.
 */
@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "c1-stove-look-then-pinch", typename: C1StoveLookPinchScenario.getTypeName()},
    {id: "c2-door-card-in-check-order", typename: C2DoorCardScenario.getTypeName()},
    {id: "c3-missing-line-ring-arrow", typename: C3MissingArrowScenario.getTypeName()},
    {id: "c4-leave-all-checked", typename: C4LeaveScenario.getTypeName()},
    {id: "c4b-leave-while-dim", typename: C4bLeaveDimScenario.getTypeName()},
    {
      id: "c5-checklist-from-file",
      typename: C5FileDrivenScenario.getTypeName(),
      parameters: {
        itemId: "stove",
        expectLabel: "Stove",
        expectPosition: "-1.2,0.9,-1.5",
        expectCount: "3",
      },
    },
    {id: "tracer-fail-control", typename: TracerFailScenario.getTypeName()},
    {id: "tracer-head-hold", typename: TracerHeadScenario.getTypeName()},
    // Demo for a screen recording, not a test.
    {id: "demo-full-flow", typename: DemoFullFlowScenario.getTypeName()},
  ]
}
