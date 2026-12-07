import {facingTowardStart, parseChecklist, ChecklistPoint} from "./ChecklistData"

/**
 * PreviewRoom (stand-in): a simple room at real size, built from the checklist
 * file so it only exists to try the Lens in Lens Studio's preview.
 *
 * - The door (90 x 200 cm) is centred on the file's door position, on a wall
 *   that faces the start position.
 * - Each checklist point gets one object from its `kind`
 *   (knob: stove, latch: window, lock: door lock, anything else: a small block),
 *   placed so the point sits on the object's front face.
 * - Everything follows the file: change a position and restart the preview.
 *
 * Positions are local cm under the floor anchor (file metres x 100).
 * Colours are light or mid tones, never black.
 */
@component
export class StandInRoom extends BaseScriptComponent {
  @input checklist: JsonAsset
  @input @hint("1 cm cube mesh") boxMesh: RenderMesh
  @input @hint("Lit material with a baseColor parameter") roomMaterial: Material

  private readonly WALL = new vec4(0.47, 0.5, 0.56, 1)
  private readonly FLOOR = new vec4(0.62, 0.6, 0.57, 1)
  private readonly TRIM = new vec4(0.86, 0.85, 0.82, 1)
  private readonly DOOR = new vec4(0.62, 0.47, 0.34, 1)
  private readonly METAL = new vec4(0.82, 0.82, 0.84, 1)
  private readonly STOVE = new vec4(0.9, 0.9, 0.88, 1)
  private readonly COOKTOP = new vec4(0.5, 0.5, 0.53, 1)
  private readonly GLASS = new vec4(0.72, 0.84, 0.92, 1)
  private readonly BLOCK = new vec4(0.75, 0.7, 0.55, 1)

  onAwake(): void {
    const data = parseChecklist(this.checklist.getString())
    const door = data.door.positionCm
    const doorFacing = facingTowardStart(door)

    const xs = data.points.map((p) => p.positionCm.x).concat([door.x])
    const zs = data.points.map((p) => p.positionCm.z).concat([door.z])
    const minX = Math.min(...xs) - 90
    const maxX = Math.max(...xs) + 90
    const nearZ = Math.max(Math.max(...zs), 0) + 60
    const farZ = Math.min(...zs)

    const room = this.group(this.getSceneObject(), "Room shell")
    // Floor: a thin light slab under the whole room.
    this.box(room, "Floor", new vec3((minX + maxX) / 2, -0.5, (nearZ + farZ) / 2), new vec3(maxX - minX, 1, nearZ - farZ), this.FLOOR)
    // The door's wall: its front face is at the door position.
    this.place(
      this.box(room, "Door wall", vec3.zero(), new vec3(Math.max(maxX - minX, 300), 250, 10), this.WALL),
      door.add(doorFacing.uniformScale(-5)).add(new vec3(0, 125 - door.y, 0)),
      doorFacing,
    )
    this.buildDoor(door, doorFacing)
    for (const p of data.points) this.buildPoint(p, doorFacing)
  }

  private buildDoor(door: vec3, facing: vec3): void {
    const root = this.group(this.getSceneObject(), "Front door")
    this.place(root, door, facing)
    // Door leaf 90 x 200 x 4, centred on the file position, 2 cm proud of the wall.
    this.box(root, "Door leaf", new vec3(0, 0, 0), new vec3(90, 200, 4), this.DOOR)
    // Frame trim around the leaf.
    this.box(root, "Frame left", new vec3(-48, 2.5, 0.5), new vec3(6, 205, 5), this.TRIM)
    this.box(root, "Frame right", new vec3(48, 2.5, 0.5), new vec3(6, 205, 5), this.TRIM)
    this.box(root, "Frame top", new vec3(0, 102.5, 0.5), new vec3(102, 5, 5), this.TRIM)
  }

  private buildPoint(p: ChecklistPoint, doorFacing: vec3): void {
    // A lock is mounted on the door, so it faces the same way as the door.
    const facing = p.kind === "lock" ? doorFacing : facingTowardStart(p.positionCm)
    const root = this.group(this.getSceneObject(), `StandIn_${p.id} (${p.kind || "block"})`)
    // The group origin is the checklist point; local +Z is the object's front.
    this.place(root, p.positionCm, facing)
    const y = p.positionCm.y
    switch (p.kind) {
      case "knob": {
        // Stove about 60 cm wide, 95 cm tall, 60 cm deep; front panel 2.5 cm behind the knob face.
        this.box(root, "Stove body", new vec3(0, 47.5 - y, -32.5), new vec3(60, 95, 60), this.STOVE)
        this.box(root, "Cooktop", new vec3(0, 95.5 - y, -32.5), new vec3(58, 1.5, 58), this.COOKTOP)
        this.box(root, "Burner left", new vec3(-14, 96.6 - y, -32.5), new vec3(18, 0.8, 18), this.METAL)
        this.box(root, "Burner right", new vec3(14, 96.6 - y, -32.5), new vec3(18, 0.8, 18), this.METAL)
        this.box(root, "Knob (checklist point)", new vec3(0, 0, -1.25), new vec3(4, 4, 2.5), this.COOKTOP)
        this.box(root, "Knob 2", new vec3(-14, 0, -1.25), new vec3(4, 4, 2.5), this.COOKTOP)
        this.box(root, "Knob 3", new vec3(14, 0, -1.25), new vec3(4, 4, 2.5), this.COOKTOP)
        break
      }
      case "latch": {
        // Sash window about 100 x 120 cm; the latch sits on the meeting rail at its centre.
        this.box(root, "Window wall", new vec3(0, 125 - y, -8), new vec3(160, 250, 10), this.WALL)
        this.box(root, "Glass", new vec3(0, 0, -3), new vec3(92, 112, 1), this.GLASS)
        this.box(root, "Frame top", new vec3(0, 57, -2.5), new vec3(100, 6, 3), this.TRIM)
        this.box(root, "Frame bottom", new vec3(0, -57, -2.5), new vec3(100, 6, 3), this.TRIM)
        this.box(root, "Frame left", new vec3(-47, 0, -2.5), new vec3(6, 120, 3), this.TRIM)
        this.box(root, "Frame right", new vec3(47, 0, -2.5), new vec3(6, 120, 3), this.TRIM)
        this.box(root, "Meeting rail", new vec3(0, -2.5, -2.5), new vec3(94, 4, 3), this.TRIM)
        this.box(root, "Latch (checklist point)", new vec3(0, 0, -0.75), new vec3(7, 2.5, 1.5), this.METAL)
        break
      }
      case "lock": {
        // Thumb-turn lock on the door leaf; its face is the checklist point.
        this.box(root, "Lock plate (checklist point)", new vec3(0, 0, -1.5), new vec3(5, 8, 3), this.METAL)
        this.box(root, "Thumb turn", new vec3(0, 0, 0.5), new vec3(1.2, 4, 1), this.COOKTOP)
        break
      }
      default: {
        this.box(root, "Block (checklist point)", new vec3(0, 0, -5), new vec3(10, 10, 10), this.BLOCK)
      }
    }
  }

  private group(parent: SceneObject, name: string): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(parent)
    return o
  }

  /** Set a local position and turn local +Z toward `facing` (horizontal). */
  private place(o: SceneObject, localPos: vec3, facing: vec3): void {
    const t = o.getTransform()
    t.setLocalPosition(localPos)
    t.setLocalRotation(quat.lookAt(facing, vec3.up()))
  }

  private box(parent: SceneObject, name: string, localPos: vec3, sizeCm: vec3, color: vec4): SceneObject {
    const o = this.group(parent, name)
    const t = o.getTransform()
    t.setLocalPosition(localPos)
    t.setLocalScale(sizeCm)
    const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
    rmv.mesh = this.boxMesh
    const mat = this.roomMaterial.clone()
    mat.mainPass.baseColor = color
    rmv.mainMaterial = mat
    return o
  }
}
