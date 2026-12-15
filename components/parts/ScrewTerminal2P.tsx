import type { ChipProps } from "@tscircuit/props"

/**
 * 2-pin 5.08mm pitch PCB screw terminal (WJ500V-5.08-2P, LCSC C8465).
 *
 * Orientation contract (board frame, at pcbRotation = 0):
 *   - pin1 at x = -2.54, pin2 at x = +2.54 (relative to pcbX/pcbY)
 *   - wire entry faces +Y (place the part on the top board edge) - verified in the 3D viewer
 *   - body courtyard spans y = -4.2 .. +3.6; polarity marks sit beside the body at x = -/+6.4
 */
export const ScrewTerminal2P = (
  props: ChipProps<{ pin1: string[]; pin2: string[] }> & {
    pin1Label: string
    pin2Label: string
    /** silkscreen polarity marks printed below the terminal, e.g. ["+", "-"] */
    silkMarks?: [string, string]
    /** silkscreen title printed between the polarity marks, e.g. "SOLAR" */
    silkTitle?: string
  },
) => {
  const {
    pin1Label,
    pin2Label,
    silkMarks = ["1", "2"],
    silkTitle,
    pcbRotation,
    ...rest
  } = props as any
  // Footprint is defined in the 180-degree-rotated frame (everything mirrored).
  return (
    <chip
      pinLabels={{ pin1: [pin1Label], pin2: [pin2Label] }}
      supplierPartNumbers={{ jlcpcb: ["C8465"] }}
      manufacturerPartNumber="WJ500V-5.08-2P"
      pcbRotation={pcbRotation}
      footprint={
        <footprint insertionDirection="from_y_neg">
          <platedhole
            portHints={["pin1"]}
            pcbX={-2.54}
            pcbY={0}
            shape="circular_hole_with_rect_pad"
            holeDiameter="1.3mm"
            rectPadWidth="2.4mm"
            rectPadHeight="2.4mm"
          />
          <platedhole
            portHints={["pin2"]}
            pcbX={2.54}
            pcbY={0}
            shape="circle"
            holeDiameter="1.3mm"
            outerDiameter="2.4mm"
          />
          {/* polarity marks beside the body (pin1 side / pin2 side), name under the pin1 mark */}
          <silkscreentext text={silkMarks[0]} pcbX={-6.4} pcbY={0.2} fontSize="2mm" />
          <silkscreentext text={silkMarks[1]} pcbX={6.4} pcbY={0.2} fontSize="2mm" />
          {silkTitle && <silkscreentext text={silkTitle} pcbX={-6.4} pcbY={-2.2} fontSize="0.8mm" />}
          <courtyardrect width="10.4mm" height="7.8mm" pcbX={0} pcbY={-0.3} />
        </footprint>
      }
      cadModel={{
        objUrl:
          "https://modelcdn.tscircuit.com/easyeda_models/assets/C8465.obj?uuid=d60ef5d423934d3393dc75fa0a07b6bd",
        stepUrl:
          "https://modelcdn.tscircuit.com/easyeda_models/assets/C8465.step?uuid=d60ef5d423934d3393dc75fa0a07b6bd",
        modelOriginPosition: { x: -2.5399879, y: 0, z: -0.000007 },
      }}
      {...rest}
    />
  )
}
