/**
 * Hand-routed power trace on the top layer.
 *
 * tscircuit interprets `pcbPath` points in the local frame of the component that owns
 * the `from` port (offset from its pcbX/pcbY and rotated with its pcbRotation). This
 * helper takes ABSOLUTE board coordinates (`via`, mm, board centre = 0,0) and converts
 * them using `fromFrame` = [pcbX, pcbY, pcbRotation] of the from-component.
 * If you move/rotate that component, update `fromFrame`; DRC flags any mismatch.
 */
export const PowerTrace = (props: {
  from: string
  to: string
  fromFrame: [number, number, number]
  via?: Array<[number, number]>
  width?: string
}) => {
  const { from, to, fromFrame, via = [], width = "1mm" } = props
  const [cx, cy, rotDeg] = fromFrame
  const r = (-rotDeg * Math.PI) / 180
  const toLocal = ([x, y]: [number, number]) => {
    const dx = x - cx
    const dy = y - cy
    return {
      x: +(dx * Math.cos(r) - dy * Math.sin(r)).toFixed(4),
      y: +(dx * Math.sin(r) + dy * Math.cos(r)).toFixed(4),
    }
  }
  return (
    <trace from={from} to={to} thickness={width} pcbPath={via.map(toLocal)} />
  )
}
