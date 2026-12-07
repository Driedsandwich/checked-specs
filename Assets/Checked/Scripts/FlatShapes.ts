/**
 * Flat line-art meshes for the Lens marks (ring, check mark, arrow, card edge).
 * Every shape is built in the local XY plane at its real size in cm, facing +Z,
 * so an object's own transform only has to place and turn it.
 */

class FlatMesh {
  private verts: number[] = []
  private indices: number[] = []
  private count = 0

  quad(a: vec2, b: vec2, c: vec2, d: vec2): void {
    const base = this.count
    for (const p of [a, b, c, d]) {
      this.verts.push(p.x, p.y, 0, 0, 0, 1, 0, 0)
      this.count++
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  /** A straight stroke from a to b, `width` cm thick. */
  stroke(a: vec2, b: vec2, width: number): void {
    const dir = b.sub(a)
    const len = dir.length
    if (len <= 0) return
    const n = new vec2(-dir.y / len, dir.x / len).uniformScale(width / 2)
    this.quad(a.sub(n), b.sub(n), b.add(n), a.add(n))
  }

  build(): RenderMesh {
    const builder = new MeshBuilder([
      {name: "position", components: 3},
      {name: "normal", components: 3, normalized: true},
      {name: "texture0", components: 2},
    ])
    builder.topology = MeshTopology.Triangles
    builder.indexType = MeshIndexType.UInt16
    builder.appendVerticesInterleaved(this.verts)
    builder.appendIndices(this.indices)
    builder.updateMesh()
    return builder.getMesh()
  }
}

/** A thin ring `diameter` cm across with a `width` cm stroke. */
export function ringMesh(diameter: number, width: number, segments = 48): RenderMesh {
  const m = new FlatMesh()
  const ro = diameter / 2
  const ri = ro - width
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2
    const a1 = ((i + 1) / segments) * Math.PI * 2
    m.quad(
      new vec2(Math.cos(a0) * ri, Math.sin(a0) * ri),
      new vec2(Math.cos(a0) * ro, Math.sin(a0) * ro),
      new vec2(Math.cos(a1) * ro, Math.sin(a1) * ro),
      new vec2(Math.cos(a1) * ri, Math.sin(a1) * ri),
    )
  }
  return m.build()
}

/** A check mark `size` cm wide, centred on the origin. */
export function checkMesh(size: number, width: number): RenderMesh {
  const m = new FlatMesh()
  const s = size / 2
  const a = new vec2(-s, 0.05 * size)
  const b = new vec2(-0.2 * size, -0.35 * size)
  const c = new vec2(s, 0.4 * size)
  m.stroke(a, b, width)
  m.stroke(b.add(new vec2(-width * 0.35, -width * 0.35)), c, width)
  return m.build()
}

/** A thin arrow `length` cm long pointing along +X, centred on the origin. */
export function arrowMesh(length: number, width: number): RenderMesh {
  const m = new FlatMesh()
  const tail = new vec2(-length / 2, 0)
  const tip = new vec2(length / 2, 0)
  const head = length * 0.35
  m.stroke(tail, tip.add(new vec2(-width * 0.5, 0)), width)
  m.stroke(tip, tip.add(new vec2(-head, head * 0.7)), width)
  m.stroke(tip, tip.add(new vec2(-head, -head * 0.7)), width)
  return m.build()
}

/** The outline of a w x h rectangle, centred on the origin. */
export function frameMesh(w: number, h: number, width: number): RenderMesh {
  const m = new FlatMesh()
  const x = w / 2
  const y = h / 2
  m.stroke(new vec2(-x - width / 2, y), new vec2(x + width / 2, y), width)
  m.stroke(new vec2(-x - width / 2, -y), new vec2(x + width / 2, -y), width)
  m.stroke(new vec2(-x, -y), new vec2(-x, y), width)
  m.stroke(new vec2(x, -y), new vec2(x, y), width)
  return m.build()
}

/** A filled w x h rectangle, centred on the origin. */
export function rectMesh(w: number, h: number): RenderMesh {
  const m = new FlatMesh()
  m.quad(new vec2(-w / 2, -h / 2), new vec2(w / 2, -h / 2), new vec2(w / 2, h / 2), new vec2(-w / 2, h / 2))
  return m.build()
}
