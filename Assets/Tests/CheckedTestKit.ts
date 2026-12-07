import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObject, findSceneObjectByName, nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"

/**
 * Shared helpers for the Checked LEAF scenarios.
 *
 * The preview head is the world camera. Tracking resets it every frame, so the
 * kit writes the head pose in every UpdateEvent while a scenario drives it; the
 * Lens reads the head in LateUpdate and sees that pose. Nothing here sets the
 * Lens's checked state: a thing only gets checked through look + pinch.
 *
 * Positions are local cm under ChecklistFloor (the preview floor), the same
 * frame as the checklist file (metres x 100).
 */

/** Head height above the preview floor (measured in this preview: camera y=0, floor y=-150 cm). */
export const EYE_HEIGHT_CM = 150
const TEXT_SIZE_PER_CM = 43.886

export interface FilePoint {
  id: string
  label: string
  kind: string
  pos: vec3
}

export interface FileData {
  lookSeconds: number
  lookMaxDistanceCm: number
  door: vec3
  points: FilePoint[]
}

export function clock(d: Date): string {
  let h = d.getHours() % 12
  if (h === 0) h = 12
  const m = d.getMinutes()
  return `${h}:${m < 10 ? "0" + m : m}`
}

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
  throw new Error("no world camera found")
}

export class CheckedTestKit {
  readonly camera: Camera
  readonly cam: Transform
  readonly anchor: Transform
  readonly file: FileData
  /** The CheckedController component (read-only use: its tunable inputs). */
  ctrl: any
  private eye = vec3.zero()
  private target = new vec3(0, 0, -100)
  private driving = false
  private interactor: DefaultLeafInteractor

  constructor(owner: BaseScriptComponent) {
    this.camera = findWorldCamera()
    this.cam = this.camera.getTransform()
    this.anchor = this.must("ChecklistFloor").getTransform()
    this.file = this.readFile()
    this.interactor = new DefaultLeafInteractor("CheckedTestInteractor")
    owner.createEvent("UpdateEvent").bind(() => {
      if (this.driving) this.apply()
    })
  }

  /** Read the same checklist file the Lens uses, straight from its JsonAsset. */
  private readFile(): FileData {
    const checked = this.must("Checked")
    const scripts = checked.getComponents("Component.ScriptComponent") as any[]
    const ctrl = scripts.find((s) => s.checklist !== undefined)
    if (!ctrl) throw new Error("CheckedController with a checklist input not found")
    this.ctrl = ctrl
    const raw = JSON.parse((ctrl.checklist as JsonAsset).getString())
    const v = (a: number[]) => new vec3(a[0] * 100, a[1] * 100, a[2] * 100)
    return {
      lookSeconds: raw.look_seconds,
      lookMaxDistanceCm: raw.look_max_distance_m * 100,
      door: v(raw.door.position),
      points: raw.points.map((p: any) => ({id: p.id, label: p.label, kind: p.kind, pos: v(p.position)})),
    }
  }

  must(name: string): SceneObject {
    const o = findSceneObjectByName(name)
    if (!o) throw new Error(`scene object "${name}" not found`)
    return o
  }

  // ---------- head ----------

  setHead(eyeLocal: vec3, targetLocal: vec3): void {
    this.eye = eyeLocal
    this.target = targetLocal
    this.driving = true
    this.apply()
  }

  release(): void {
    this.driving = false
  }

  headLocal(): vec3 {
    return this.eye
  }

  /**
   * The head (camera) transform as the Lens sees it in LateUpdate. Tracking
   * resets the camera at the start of each frame, so code that runs between
   * that reset and the kit's UpdateEvent would read the tracked pose; this
   * re-applies the driven pose first.
   */
  head(): Transform {
    if (this.driving) this.apply()
    return this.cam
  }

  private apply(): void {
    const w = this.anchor.getWorldTransform()
    const e = w.multiplyPoint(this.eye)
    const t = w.multiplyPoint(this.target)
    this.cam.setWorldPosition(e)
    this.cam.setWorldRotation(quat.lookAt(e.sub(t).normalize(), vec3.up()))
  }

  /** Eye position at a straight-line distance `dist3d` from `p`, on the side facing the start position. */
  standPoint(p: vec3, dist3d: number): vec3 {
    const dy = EYE_HEIGHT_CM - p.y
    const horiz = Math.sqrt(Math.max(dist3d * dist3d - dy * dy, 1))
    let dir = new vec3(-p.x, 0, -p.z)
    dir = dir.length > 0.001 ? dir.normalize() : new vec3(0, 0, 1)
    return new vec3(p.x + dir.x * horiz, EYE_HEIGHT_CM, p.z + dir.z * horiz)
  }

  /** Eye `floorDist` cm in front of the door (toward the start), at eye height. */
  doorStand(floorDist: number): vec3 {
    const d = this.file.door
    let dir = new vec3(-d.x, 0, -d.z)
    dir = dir.length > 0.001 ? dir.normalize() : new vec3(0, 0, 1)
    return new vec3(d.x + dir.x * floorDist, EYE_HEIGHT_CM, d.z + dir.z * floorDist)
  }

  floorDistToDoor(eye: vec3): number {
    const d = this.file.door
    return Math.sqrt((eye.x - d.x) * (eye.x - d.x) + (eye.z - d.z) * (eye.z - d.z))
  }

  /** Move the head in a straight line over `ms`, calling `onFrame` every frame. */
  async walk(to: vec3, lookAt: vec3, ms: number, onFrame?: (eye: vec3) => void): Promise<void> {
    const from = this.eye
    const start = getTime()
    while (true) {
      const k = Math.min(1, ((getTime() - start) * 1000) / ms)
      this.setHead(vec3.lerp(from, to, k), lookAt)
      if (onFrame) onFrame(this.eye)
      if (k >= 1) break
      await nextFrame()
    }
  }

  /** Stand `dist3d` cm from a point, look straight at it, and hold for `ms`. */
  async lookAt(p: vec3, dist3d: number, ms: number): Promise<void> {
    this.setHead(this.standPoint(p, dist3d), p)
    await sleep(ms)
  }

  // ---------- Lens objects ----------

  itemLocal(id: string): vec3 {
    return this.must(`Item_${id}`).getTransform().getLocalPosition()
  }

  isChecked(id: string): boolean {
    return this.must(`Mark_${id}`).enabled
  }

  markTime(id: string): string {
    return (this.must(`MarkTime_${id}`).getComponent("Component.Text") as Text).text
  }

  alphaOf(o: SceneObject): number {
    return (o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual).mainPass.baseColor.a
  }

  ringAlpha(id: string): number {
    return this.alphaOf(this.must(`LookRing_${id}`))
  }

  /** Width in cm of an object's flat mesh, as rendered (mesh bounds x world scale). */
  meshWidthCm(o: SceneObject): number {
    const rmv = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
    return (rmv.mesh.aabbMax.x - rmv.mesh.aabbMin.x) * o.getTransform().getWorldScale().x
  }

  textEmCm(t: Text): number {
    return (t.size / TEXT_SIZE_PER_CM) * t.getSceneObject().getTransform().getWorldScale().y
  }

  row(id: string): SceneObject {
    return this.must(`CardRow_${id}`)
  }

  rowPart(id: string, part: string): SceneObject {
    const r = this.row(id)
    const found = findSceneObject((o) => (o.name === part && o.getParent() === r ? o : undefined))
    if (!found) throw new Error(`${part} under CardRow_${id} not found`)
    return found
  }

  rowText(id: string, part: string): Text {
    return this.rowPart(id, part).getComponent("Component.Text") as Text
  }

  rowY(id: string): number {
    return this.row(id).getTransform().getLocalPosition().y
  }

  cardVisible(): boolean {
    return this.must("DoorCard").enabled
  }

  toWorld(local: vec3): vec3 {
    return this.anchor.getWorldTransform().multiplyPoint(local)
  }

  // ---------- actions ----------

  /** One standard pinch on a thing's pinch target (SIK trigger through LEAF). */
  async pinch(id: string): Promise<void> {
    const target = findInteractableByName(`PinchTarget_${id}`)
    if (!target) throw new Error(`PinchTarget_${id} not found`)
    await this.interactor.trigger(target)
    await sleep(150)
  }

  async pressLeave(): Promise<void> {
    const root = this.must("LeaveButton")
    let button = root.getComponent(Interactable.getTypeName()) as Interactable
    if (isNull(button)) button = findInteractableByName("LeaveButton")
    if (!button || isNull(button)) throw new Error("LeaveButton interactable not found")
    await this.interactor.trigger(button)
    await nextFrame()
  }

  /** Check a thing the honest way: stand 1.2 m away, look for longer than the file's look time, pinch. */
  async lookAndPinch(id: string, p?: vec3): Promise<string> {
    const pos = p ?? this.itemLocal(id)
    await this.lookAt(pos, 120, this.file.lookSeconds * 1000 + 300)
    const before = clock(new Date())
    await this.pinch(id)
    const after = clock(new Date())
    expect(this.isChecked(id), `${id} is checked after look + pinch`).toBe(true)
    const t = this.markTime(id)
    expect(t === before || t === after, `${id} time "${t}" is the device clock (${before}/${after})`).toBe(true)
    return t
  }
}

export function near(a: number, b: number, tol: number): boolean {
  return Math.abs(a - b) <= tol
}

/** Reads the Leave button's brightness from its edge ring, its label and the UIKit button. */
export function leaveBrightness(kit: CheckedTestKit): {edge: number; label: number; button: number} {
  const edge = kit.alphaOf(kit.must("LeaveEdge"))
  const label = (kit.must("LeaveLabel").getComponent("Component.Text") as Text).textFill.color.a
  const scripts = kit.must("LeaveButton").getComponents("Component.ScriptComponent") as any[]
  const btn = scripts.find((s) => s.opacity !== undefined && s.onTriggerUp !== undefined)
  return {edge, label, button: btn ? btn.opacity : -1}
}

/** Waits for the summary to show after Leave and returns how long it stayed, in seconds. */
export async function summaryDuration(kit: CheckedTestKit): Promise<number> {
  const summary = kit.must("LeaveSummary")
  const on = getTime()
  await waitUntil(() => !summary.enabled, 4000, () => "summary never went away")
  return getTime() - on
}
