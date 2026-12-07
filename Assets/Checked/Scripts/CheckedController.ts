import {Interactable} from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {GradientParameters} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {RoundedRectangleVisual} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleVisual"
import {Checklist, ChecklistPoint, facingTowardStart, formatClock, parseChecklist} from "./ChecklistData"
import {arrowMesh, checkMesh, frameMesh, rectMesh, ringMesh} from "./FlatShapes"

// Visual spec: calm green for lines and marks, a deeper green for glow edges,
// pale green for text. State is shown by brightness only, never by colour.
const LINE = new vec3(0x6c / 255, 0xf2 / 255, 0xa6 / 255) // #6CF2A6
const GLOW = new vec3(0x2f / 255, 0xd2 / 255, 0x7f / 255) // #2FD27F
const TEXT = new vec3(0xd9 / 255, 0xff / 255, 0xe9 / 255) // #D9FFE9

const TEXT_SIZE_PER_CM = 43.886 // Text.size for a 1 cm em square in world space

interface RowParts {
  root: SceneObject
  check: SceneObject
  ring: SceneObject
  ringPass: Pass
  label: Text
  time: Text
  arrow: SceneObject
}

interface Item {
  point: ChecklistPoint
  root: SceneObject
  ring: SceneObject
  ringPass: Pass
  mark: SceneObject
  markTime: Text
  edgeArrow: SceneObject
  row: RowParts
  dwell: number
  ready: boolean
  hovered: boolean
  timeText: string
}

/**
 * Checked: look at a real thing long enough from close enough, pinch, and a
 * small check with the time stays on it. At the front door a card lists what
 * was checked and when; a Leave button closes it with "Checked N of M".
 *
 * Everything about the items (names, positions, count, look time, look
 * distance) comes from the checklist file. Positions are local cm under the
 * floor anchor this object sits in (file metres x 100).
 *
 * The head pose is read in LateUpdate, after tracking and other scripts have
 * moved the camera for this frame.
 */
@component
export class CheckedController extends BaseScriptComponent {
  @input checklist: JsonAsset
  @input @hint("World camera (the user's head)") camera: Camera
  @input @hint("Unlit, transparent, two-sided material for marks") markMaterial: Material
  @input @hint("Card on the wall beside the door (authored, placed by this script)") doorCard: SceneObject
  @input @hint("UIKit Button under the card") leaveButton: SceneObject

  @input @hint("Looking at = the point is within this angle of the centre of view") lookAngleDeg: number = 10
  @input pinchTargetDiameterCm: number = 15
  @input ringDiameterCm: number = 10
  @input uncheckedBrightness: number = 0.35
  @input markHeightCm: number = 5
  @input markCheckCm: number = 2
  @input markTimeTextCm: number = 2

  @input @hint("Card shows within this floor distance of the door") cardShowDistanceM: number = 1.5
  @input @hint("Card hides past this floor distance (no flicker at the edge)") cardHideDistanceM: number = 1.8
  @input cardWidthCm: number = 28
  @input cardMinHeightCm: number = 16
  @input cardTextCm: number = 3
  @input cardTimeTextCm: number = 2
  @input @hint("Card inner edge, measured right of the door centre") cardInnerEdgeFromDoorCm: number = 50
  @input cardCentreHeightM: number = 1.2
  @input leaveButtonSizeCm: number = 4
  @input @hint("Leave button centre, measured below the card's bottom edge") leaveButtonBelowCardCm: number = 5
  @input summarySeconds: number = 2
  @input edgeArrowDistanceCm: number = 120

  private data: Checklist
  private items: Item[] = []
  private checkOrder: Item[] = []
  private anchorT: Transform
  private cardT: Transform
  private cardHeight = 16
  private button: Button
  private buttonEdgePass: Pass
  private leaveLabel: Text
  private summary: SceneObject
  private summaryText: Text
  private summaryUntil = -1
  private near = false
  private dismissed = false
  private cardVisible = false
  private started = false
  private buttonStyled = false

  onAwake(): void {
    this.data = parseChecklist(this.checklist.getString())
    this.anchorT = this.getSceneObject().getTransform()
    const itemsGroup = this.child(this.getSceneObject(), "CheckItems")
    const edgeGroup = this.child(this.getSceneObject(), "EdgeArrows")
    this.buildCard()
    for (const p of this.data.points) this.items.push(this.buildItem(p, itemsGroup, edgeGroup))
    this.layoutRows()
    // The UIKit button wakes after this script (it sits lower in the hierarchy),
    // so hook up its press once every script has woken.
    this.createEvent("OnStartEvent").bind(() => {
      this.button = this.leaveButton.getComponent(Button.getTypeName()) as Button
      this.button.onTriggerUp.add(() => this.onLeave())
      this.layoutRows()
    })
    this.createEvent("LateUpdateEvent").bind(() => this.tick())
    print(
      `[Checked] loaded ${this.data.points.length} points (${this.data.points.map((p) => p.label).join(", ")}); ` +
        `look ${this.data.lookSeconds}s within ${this.data.lookMaxDistanceCm / 100}m`,
    )
  }

  // ---------- building ----------

  private buildItem(p: ChecklistPoint, itemsGroup: SceneObject, edgeGroup: SceneObject): Item {
    const root = this.child(itemsGroup, `Item_${p.id}`)
    root.getTransform().setLocalPosition(p.positionCm)

    // Invisible pinch target: a sphere a bit bigger than the small real thing.
    const target = this.child(root, `PinchTarget_${p.id}`)
    const collider = target.createComponent("Physics.ColliderComponent") as ColliderComponent
    const sphere = Shape.createSphereShape()
    sphere.radius = this.pinchTargetDiameterCm / 2
    collider.shape = sphere
    collider.fitVisual = false
    const interactable = target.createComponent(Interactable.getTypeName()) as Interactable

    const ringObj = this.child(root, `LookRing_${p.id}`)
    const ringPass = this.shape(ringObj, ringMesh(this.ringDiameterCm, 0.3), LINE, this.uncheckedBrightness)

    const mark = this.child(root, `Mark_${p.id}`)
    mark.getTransform().setLocalPosition(new vec3(0, this.markHeightCm, 0))
    const markCheck = this.child(mark, `MarkCheck_${p.id}`)
    markCheck.getTransform().setLocalPosition(new vec3(-1.6, 0, 0))
    this.shape(markCheck, checkMesh(this.markCheckCm, 0.35), LINE, 1)
    const markTime = this.text(mark, `MarkTime_${p.id}`, this.markTimeTextCm, TEXT, 1, HorizontalAlignment.Left)
    markTime.getSceneObject().getTransform().setLocalPosition(new vec3(-0.2, 0, 0))
    // The time starts just right of the check mark (layout rect in local cm).
    markTime.layoutRect = Rect.create(0, this.markTimeTextCm * 4, -this.markTimeTextCm, this.markTimeTextCm)
    mark.enabled = false

    const edgeArrow = this.child(edgeGroup, `EdgeArrow_${p.id}`)
    this.shape(edgeArrow, arrowMesh(4, 0.3), LINE, 1)
    edgeArrow.enabled = false

    const item: Item = {
      point: p,
      root,
      ring: ringObj,
      ringPass,
      mark,
      markTime,
      edgeArrow,
      row: this.buildRow(p),
      dwell: 0,
      ready: false,
      hovered: false,
      timeText: "",
    }
    interactable.onHoverEnter.add(() => (item.hovered = true))
    interactable.onHoverExit.add(() => (item.hovered = false))
    interactable.onTriggerStart.add(() => this.onPinch(item))
    return item
  }

  private buildCard(): void {
    const door = this.data.door.positionCm
    const facing = facingTowardStart(door)
    const right = vec3.up().cross(facing)
    const rows = this.data.points.length
    const rowH = this.cardTextCm * 1.45
    this.cardHeight = Math.max(this.cardMinHeightCm, rows * rowH + 3)

    // On the wall just past the door frame, on the right as you face the door.
    this.cardT = this.doorCard.getTransform()
    const centre = door
      .add(right.uniformScale(this.cardInnerEdgeFromDoorCm + this.cardWidthCm / 2))
      .add(facing.uniformScale(0.6))
    this.cardT.setLocalPosition(new vec3(centre.x, this.cardCentreHeightM * 100, centre.z))
    this.cardT.setLocalRotation(quat.lookAt(facing, vec3.up()))

    const panel = this.child(this.doorCard, "CardPanel")
    this.shape(panel, rectMesh(this.cardWidthCm, this.cardHeight), GLOW, 0.07)
    const glow = this.child(this.doorCard, "CardGlow")
    this.shape(glow, frameMesh(this.cardWidthCm, this.cardHeight, 0.9), GLOW, 0.22)
    const edge = this.child(this.doorCard, "CardEdge")
    this.shape(edge, frameMesh(this.cardWidthCm, this.cardHeight, 0.25), GLOW, 0.95)

    // Leave button: UIKit Button, about 4 cm, under the card.
    const bt = this.leaveButton.getTransform()
    bt.setLocalPosition(new vec3(0, -this.cardHeight / 2 - this.leaveButtonBelowCardCm, 0.2))
    bt.setLocalRotation(quat.quatIdentity())
    const bEdge = this.child(this.leaveButton, "LeaveEdge")
    bEdge.getTransform().setLocalPosition(new vec3(0, 0, 0.6))
    this.buttonEdgePass = this.shape(bEdge, ringMesh(this.leaveButtonSizeCm + 0.4, 0.25), GLOW, this.uncheckedBrightness)
    this.leaveLabel = this.text(this.leaveButton, "LeaveLabel", 1.1, TEXT, this.uncheckedBrightness, HorizontalAlignment.Center)
    this.leaveLabel.text = "Leave"
    this.leaveLabel.getSceneObject().getTransform().setLocalPosition(new vec3(0, 0, 0.8))

    // "Checked N of M" shows where the card was, for a moment after Leave.
    this.summary = this.child(this.getSceneObject(), "LeaveSummary")
    this.summary.getTransform().setLocalPosition(this.cardT.getLocalPosition())
    this.summary.getTransform().setLocalRotation(this.cardT.getLocalRotation())
    this.summaryText = this.text(this.summary, "LeaveSummaryText", this.cardTextCm, TEXT, 1, HorizontalAlignment.Center)
    this.summary.enabled = false
  }

  private buildRow(p: ChecklistPoint): RowParts {
    const root = this.child(this.doorCard, `CardRow_${p.id}`)
    const left = -this.cardWidthCm / 2
    const check = this.child(root, "RowCheck")
    check.getTransform().setLocalPosition(new vec3(left + 2.9, 0, 0.1))
    this.shape(check, checkMesh(2.4, 0.35), LINE, 1)
    const ring = this.child(root, "RowRing")
    ring.getTransform().setLocalPosition(new vec3(left + 2.9, 0, 0.1))
    const ringPass = this.shape(ring, ringMesh(2.2, 0.22), LINE, this.uncheckedBrightness)
    const label = this.text(root, "RowLabel", this.cardTextCm, TEXT, 1, HorizontalAlignment.Left)
    label.getSceneObject().getTransform().setLocalPosition(new vec3(left + 5.4, 0, 0.1))
    label.layoutRect = Rect.create(0, 14.5, -this.cardTextCm, this.cardTextCm)
    label.horizontalOverflow = HorizontalOverflow.Shrink
    label.text = p.label
    const time = this.text(root, "RowTime", this.cardTimeTextCm, TEXT, 0.85, HorizontalAlignment.Right)
    time.getSceneObject().getTransform().setLocalPosition(new vec3(-left - 1.4, -0.3, 0.1))
    time.layoutRect = Rect.create(-7, 0, -this.cardTimeTextCm, this.cardTimeTextCm)
    const arrow = this.child(root, "RowArrow")
    arrow.getTransform().setLocalPosition(new vec3(-left - 3.6, 0, 0.1))
    this.shape(arrow, arrowMesh(4, 0.25), LINE, 1)
    return {root, check, ring, ringPass, label, time, arrow}
  }

  // ---------- behaviour ----------

  private onPinch(item: Item): void {
    if (!item.ready) {
      print(`[Checked] pinch on ${item.point.id} ignored (looked ${item.dwell.toFixed(2)}s)`)
      return
    }
    item.timeText = formatClock(new Date())
    const i = this.checkOrder.indexOf(item)
    if (i >= 0) this.checkOrder.splice(i, 1)
    this.checkOrder.push(item)
    item.markTime.text = item.timeText
    item.mark.enabled = true
    this.layoutRows()
    print(`[Checked] ${item.point.id} checked at ${item.timeText}`)
  }

  private onLeave(): void {
    if (!this.cardVisible) return
    const n = this.checkOrder.length
    const m = this.items.length
    this.summaryText.text = `Checked ${n} of ${m}`
    this.summary.enabled = true
    this.summaryUntil = getTime() + this.summarySeconds
    this.dismissed = true
    this.setCardVisible(false)
    print(`[Checked] Leave pressed: Checked ${n} of ${m}`)
  }

  /** Checked items in the order they were checked, then unchecked ones in file order. */
  private layoutRows(): void {
    const ordered = this.checkOrder.concat(this.items.filter((it) => this.checkOrder.indexOf(it) < 0))
    const rowH = this.cardTextCm * 1.45
    const top = ((ordered.length - 1) * rowH) / 2
    ordered.forEach((it, i) => {
      const checked = this.checkOrder.indexOf(it) >= 0
      it.row.root.getTransform().setLocalPosition(new vec3(0, top - i * rowH, 0))
      it.row.check.enabled = checked
      it.row.ring.enabled = !checked
      it.row.time.getSceneObject().enabled = checked
      it.row.time.text = checked ? it.timeText : ""
      it.row.arrow.enabled = !checked
    })
    const all = this.checkOrder.length === this.items.length
    const level = all ? 1 : this.uncheckedBrightness
    this.setPassAlpha(this.buttonEdgePass, GLOW, level)
    this.leaveLabel.textFill.color = new vec4(TEXT.x, TEXT.y, TEXT.z, level)
    if (this.button && this.button.initialized) this.button.opacity = level
  }

  private tick(): void {
    if (!this.started) {
      // Hide the card only after its UIKit button has had its first update.
      this.started = true
      this.setCardVisible(false)
      return
    }
    if (!this.buttonStyled && this.button && this.button.initialized) this.styleLeaveButton()
    const dt = getDeltaTime()
    const camT = this.camera.getTransform()
    const headW = camT.getWorldPosition()
    const inv = this.anchorT.getInvertedWorldTransform()
    const head = inv.multiplyPoint(headW)
    const fwd = inv.multiplyDirection(camT.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))).normalize()
    const lookCos = Math.cos((this.lookAngleDeg * Math.PI) / 180)

    for (const it of this.items) {
      const to = it.point.positionCm.sub(head)
      const dist = to.length
      const looking = dist > 0.001 && dist <= this.data.lookMaxDistanceCm && fwd.dot(to.uniformScale(1 / dist)) >= lookCos
      it.dwell = looking ? it.dwell + dt : 0
      it.ready = it.dwell >= this.data.lookSeconds

      const checked = this.checkOrder.indexOf(it) >= 0
      // Unchecked things carry a faint ring; it goes solid when a pinch will count.
      it.ring.enabled = !checked || it.ready
      this.setPassAlpha(it.ringPass, LINE, it.ready ? 1 : this.uncheckedBrightness)
      it.ring.getTransform().setLocalScale(vec3.one().uniformScale(it.hovered ? 1.15 : 1))
      this.faceHead(it.ring.getTransform(), headW)
      if (it.mark.enabled) this.faceHead(it.mark.getTransform(), headW)
    }

    // The card follows the floor distance to the door, with a little hysteresis.
    const door = this.data.door.positionCm
    const floorDist = Math.sqrt((head.x - door.x) * (head.x - door.x) + (head.z - door.z) * (head.z - door.z))
    if (floorDist > this.cardHideDistanceM * 100) {
      this.near = false
      this.dismissed = false
    } else if (floorDist <= this.cardShowDistanceM * 100) {
      this.near = true
    }
    this.setCardVisible(this.near && !this.dismissed)
    if (this.cardVisible) this.pointRowArrows()
    this.updateEdgeArrows(camT)

    if (this.summaryUntil > 0 && getTime() >= this.summaryUntil) {
      this.summaryUntil = -1
      this.summary.enabled = false
    }
  }

  private setCardVisible(v: boolean): void {
    if (v === this.cardVisible && this.doorCard.enabled === v) return
    this.cardVisible = v
    this.doorCard.enabled = v
    if (v) this.layoutRows()
    print(`[Checked] card ${v ? "shown" : "hidden"}`)
  }

  /** Each unchecked row's arrow points (in the card's plane) toward its thing. */
  private pointRowArrows(): void {
    const cardInv = this.cardT.getInvertedWorldTransform()
    const anchorW = this.anchorT.getWorldTransform()
    for (const it of this.items) {
      if (!it.row.arrow.enabled) continue
      const from = it.row.arrow.getTransform().getWorldPosition()
      const toW = anchorW.multiplyPoint(it.point.positionCm)
      const d = cardInv.multiplyDirection(toW.sub(from))
      const planar = new vec2(d.x, d.y)
      const angle = planar.length > 0.2 * d.length ? Math.atan2(d.y, d.x) : -Math.PI / 2
      it.row.arrow.getTransform().setLocalRotation(quat.angleAxis(angle, vec3.forward()))
    }
  }

  /** While the card shows, an unchecked thing that is out of view gets an arrow at the edge of the view. */
  private updateEdgeArrows(camT: Transform): void {
    const camInv = camT.getInvertedWorldTransform()
    const camRot = camT.getWorldRotation()
    const anchorW = this.anchorT.getWorldTransform()
    const tanV = Math.tan(this.camera.fov / 2)
    const tanH = tanV * this.camera.aspect
    for (const it of this.items) {
      const checked = this.checkOrder.indexOf(it) >= 0
      const v = camInv.multiplyPoint(anchorW.multiplyPoint(it.point.positionCm))
      const inView = v.z < 0 && Math.abs(v.x / -v.z) <= tanH && Math.abs(v.y / -v.z) <= tanV
      const show = this.cardVisible && !checked && !inView
      if (it.edgeArrow.enabled !== show) it.edgeArrow.enabled = show
      if (!show) continue
      let dx = v.x
      let dy = v.y
      if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dx = -1
      const a = tanH * 0.8
      const b = tanV * 0.8
      const s = 1 / Math.sqrt((dx / a) * (dx / a) + (dy / b) * (dy / b))
      const D = this.edgeArrowDistanceCm
      const local = new vec3(dx * s * D, dy * s * D, -D)
      const t = it.edgeArrow.getTransform()
      t.setWorldPosition(camT.getWorldTransform().multiplyPoint(local))
      t.setWorldRotation(camRot.multiply(quat.angleAxis(Math.atan2(dy, dx), vec3.forward())))
    }
  }

  /**
   * The UIKit Ghost button has a clear fill, but its hover and pressed borders
   * are grey and yellow. Keep every state in the card's green instead.
   */
  private styleLeaveButton(): void {
    this.buttonStyled = true
    const v = this.button.visual
    if (!(v instanceof RoundedRectangleVisual)) return
    const green = (alpha: number): GradientParameters => {
      const c = new vec4(GLOW.x, GLOW.y, GLOW.z, alpha)
      return {type: "Linear", start: new vec2(-1, 0), end: new vec2(1, 0), stop0: {percent: 0, color: c}, stop1: {percent: 1, color: c}}
    }
    v.borderHoveredGradient = green(0.6)
    v.borderTriggeredGradient = green(1)
  }

  // ---------- helpers ----------

  private faceHead(t: Transform, headW: vec3): void {
    const d = headW.sub(t.getWorldPosition())
    if (d.length < 0.001) return
    t.setWorldRotation(quat.lookAt(d.normalize(), vec3.up()))
  }

  private child(parent: SceneObject, name: string): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(parent)
    return o
  }

  private shape(o: SceneObject, mesh: RenderMesh, color: vec3, alpha: number): Pass {
    const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = mesh
    const mat = this.markMaterial.clone()
    rmv.mainMaterial = mat
    this.setPassAlpha(mat.mainPass, color, alpha)
    return mat.mainPass
  }

  private setPassAlpha(pass: Pass, color: vec3, alpha: number): void {
    pass.baseColor = new vec4(color.x, color.y, color.z, alpha)
  }

  private text(parent: SceneObject, name: string, emCm: number, color: vec3, alpha: number, align: HorizontalAlignment): Text {
    const o = this.child(parent, name)
    const t = o.createComponent("Component.Text") as Text
    t.size = emCm * TEXT_SIZE_PER_CM
    t.horizontalAlignment = align
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = HorizontalOverflow.Overflow
    t.depthTest = false
    t.twoSided = false
    t.textFill.color = new vec4(color.x, color.y, color.z, alpha)
    return t
  }
}
