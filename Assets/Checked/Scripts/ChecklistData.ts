/**
 * Reads the checklist file (Assets/Checklist/check_points.json, schema "checked-points/1").
 *
 * The file is the AI-facing interface: item names, positions, the item count and
 * the look rule (look_seconds, look_max_distance_m) all come from it. Nothing
 * here hard-codes an item.
 *
 * File units are metres in the room (x right, y up from the floor, z toward the
 * start position). Lens Studio uses centimetres, so positions are multiplied by
 * 100 and used as local positions under the floor anchor.
 */

export interface ChecklistDoor {
  id: string
  label: string
  /** Local position in cm under the floor anchor. */
  positionCm: vec3
}

export interface ChecklistPoint {
  id: string
  label: string
  kind: string
  /** Local position in cm under the floor anchor. */
  positionCm: vec3
}

export interface Checklist {
  lookSeconds: number
  lookMaxDistanceCm: number
  door: ChecklistDoor
  points: ChecklistPoint[]
}

function readVec(raw: any, where: string): vec3 {
  if (!Array.isArray(raw) || raw.length !== 3 || raw.some((v) => typeof v !== "number" || !isFinite(v))) {
    throw new Error(`checklist: ${where}.position must be [x, y, z] in metres`)
  }
  return new vec3(raw[0] * 100, raw[1] * 100, raw[2] * 100)
}

function readPositiveNumber(raw: any, key: string): number {
  const v = raw[key]
  if (typeof v !== "number" || !isFinite(v) || v <= 0) {
    throw new Error(`checklist: "${key}" must be a positive number`)
  }
  return v
}

export function parseChecklist(text: string): Checklist {
  const raw = JSON.parse(text)
  const lookSeconds = readPositiveNumber(raw, "look_seconds")
  const lookMaxDistanceM = readPositiveNumber(raw, "look_max_distance_m")
  if (!raw.door) throw new Error('checklist: "door" is missing')
  const door: ChecklistDoor = {
    id: String(raw.door.id ?? "door"),
    label: String(raw.door.label ?? "Door"),
    positionCm: readVec(raw.door.position, "door"),
  }
  if (!Array.isArray(raw.points) || raw.points.length === 0) {
    throw new Error('checklist: "points" must be a non-empty list')
  }
  const seen: {[id: string]: boolean} = {}
  const points: ChecklistPoint[] = raw.points.map((p: any, i: number) => {
    const id = String(p.id ?? `point_${i}`)
    if (seen[id]) throw new Error(`checklist: duplicate point id "${id}"`)
    seen[id] = true
    return {
      id: id,
      label: String(p.label ?? id),
      kind: String(p.kind ?? ""),
      positionCm: readVec(p.position, `points[${i}]`),
    }
  })
  return {lookSeconds, lookMaxDistanceCm: lookMaxDistanceM * 100, door, points}
}

/**
 * The horizontal direction (unit, y = 0) an object at `pos` should face so its
 * front looks back toward the start position (x = 0, z = 0), snapped to the
 * nearest wall axis so stand-ins line up like furniture against walls.
 */
export function facingTowardStart(pos: vec3): vec3 {
  const dx = -pos.x
  const dz = -pos.z
  if (Math.abs(dz) >= Math.abs(dx)) return new vec3(0, 0, dz >= 0 ? 1 : -1)
  return new vec3(dx >= 0 ? 1 : -1, 0, 0)
}

/** Format a device-clock time as h:mm (for example 8:01). */
export function formatClock(d: Date): string {
  let h = d.getHours() % 12
  if (h === 0) h = 12
  const m = d.getMinutes()
  return `${h}:${m < 10 ? "0" + m : m}`
}
