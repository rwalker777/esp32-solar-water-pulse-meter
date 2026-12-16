/**
 * Hand-routed power trace on the top layer.
 *
 * tscircuit interprets `pcbPath` points in the local frame of the component that owns
 * the `from` port (offset from its pcbX/pcbY and rotated with its pcbRotation). This
 * helper takes ABSOLUTE board coordinates (`via`, mm, origin 0,0; the board outline spans
 * x -32.5..32.5, y -32.5..24.5, so the origin is 4mm below the board centre) and converts
 * them using `fromFrame` = [pcbX, pcbY, pcbRotation] of the from-component.
 * If you move/rotate that component, update `fromFrame`; DRC flags any mismatch.
 * A waypoint with a third element ("top" | "bottom") places a via there and continues on that layer.
 */
export const PowerTrace = (props: {
  from: string
  to: string
  fromFrame: [number, number, number]
  via?: Array<[number, number] | [number, number, "top" | "bottom"]>
  width?: string
}) => {
  const { from, to, fromFrame, via = [], width = "1mm" } = props
  const [cx, cy, rotDeg] = fromFrame
  const r = (-rotDeg * Math.PI) / 180
  let layer: "top" | "bottom" = "top"
  const pcbPath = via.map(([x, y, toLayer]) => {
    const dx = x - cx
    const dy = y - cy
    const p: any = {
      x: +(dx * Math.cos(r) - dy * Math.sin(r)).toFixed(4),
      y: +(dx * Math.sin(r) + dy * Math.cos(r)).toFixed(4),
    }
    if (toLayer && toLayer !== layer) {
      Object.assign(p, { via: true, fromLayer: layer, toLayer })
      layer = toLayer
    }
    return p
  })
  // Name from the endpoints (".U_LDO > .VIN" -> "U_LDO_VIN"); every from/to pair on the board is unique.
  const tag = (sel: string) => sel.replace(/[\s.]/g, "").replace(">", "_")
  return <trace name={`pt_${tag(from)}__${tag(to)}`} from={from} to={to} thickness={width} pcbPath={pcbPath} />
}
