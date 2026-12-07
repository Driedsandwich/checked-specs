import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"

function findWorldCamera(): Camera {
  const target = global.scene.liveTarget ?? global.scene.captureTarget
  const stack: SceneObject[] = []
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) stack.push(global.scene.getRootObject(i))
  while (stack.length > 0) {
    const o = stack.pop()
    const cam = o.getComponent("Component.Camera") as Camera
    if (!isNull(cam) && cam.type === Camera.Type.Perspective && cam.renderTarget.isSame(target)) return cam
    for (let i = 0; i < o.getChildrenCount(); i++) stack.push(o.getChild(i))
  }
  throw new Error("no world camera")
}

/**
 * Probe: can a scenario hold the preview head (world camera) at a pose?
 * Prints what happens with a single write and with a write every frame.
 */
@component
export class TracerHeadScenario extends Scenario {
  async run(): Promise<void> {
    const t = findWorldCamera().getTransform()
    print(`[tracer] start pose pos=${t.getWorldPosition()} rot=${t.getWorldRotation()}`)

    const p1 = new vec3(30, -20, -40)
    t.setWorldPosition(p1)
    await sleep(500)
    print(`[tracer] single write: after 500 ms pos=${t.getWorldPosition()} (wrote ${p1})`)

    const p2 = new vec3(-50, 10, -80)
    const r2 = quat.fromEulerAngles(-0.3, 0.5, 0)
    let frames = 0
    let maxErr = 0
    const upd = this.createEvent("UpdateEvent")
    upd.bind(() => {
      t.setWorldPosition(p2)
      t.setWorldRotation(r2)
      frames++
    })
    const late = this.createEvent("LateUpdateEvent")
    late.bind(() => {
      if (frames > 0) maxErr = Math.max(maxErr, t.getWorldPosition().distance(p2))
    })
    await sleep(2000)
    upd.enabled = false
    late.enabled = false
    print(`[tracer] per-frame write: frames=${frames} maxErr=${maxErr.toFixed(3)} final=${t.getWorldPosition()}`)
    expect(frames > 10, "per-frame writes ran").toBe(true)
    expect(maxErr < 0.5, "camera pose held under per-frame writes").toBe(true)
  }
}
