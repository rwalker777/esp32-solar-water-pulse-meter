import type { LedProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["anode", "pos"],
  pin2: ["cathode", "neg"],
} as const

/**
 * KT-0603R red 0603 LED (LCSC C2286). Anode on the left, cathode on the right at pcbRotation 0.
 *
 * Polarity marks: thick bar on the CATHODE side plus a diode arrow between the pads. The generic
 * "0603" LED footprint closes its outline around pin 1 (the anode), which reads as a cathode mark;
 * on the first boards (dc4d935) this LED came back fitted backwards.
 *
 * JLC's library part has its anode on the RIGHT at 0 degrees, so tscircuit adds 180 to the rotation in
 * pick_and_place.csv. That is correct: do not "fix" it to 0.
 *
 * Pads are the generic 0603 ones (not EasyEDA's 0.8x0.8 at +-0.75), so the board copper is unchanged.
 */
export const KT_0603R = (props: LedProps) => (
  <led
    pinLabels={pinLabels}
    supplierPartNumbers={{ jlcpcb: ["C2286"] }}
    manufacturerPartNumber="KT-0603R"
    footprint={
      <footprint>
        <smtpad portHints={["pin1", "anode", "pos"]} shape="rect" pcbX={-0.825} pcbY={0} width={0.8} height={0.95} />
        <smtpad portHints={["pin2", "cathode", "neg"]} shape="rect" pcbX={0.825} pcbY={0} width={0.8} height={0.95} />
        {/* outline, open at the anode, closed by a thick bar at the cathode */}
        <silkscreenpath route={[{ x: -0.825, y: 0.8 }, { x: 1.45, y: 0.8 }]} />
        <silkscreenpath route={[{ x: -0.825, y: -0.8 }, { x: 1.45, y: -0.8 }]} />
        <silkscreenpath strokeWidth="0.25mm" route={[{ x: 1.45, y: 0.8 }, { x: 1.45, y: -0.8 }]} />
        {/* diode arrow between the pads: points at the cathode bar */}
        <silkscreenpath route={[{ x: -0.2, y: 0.3 }, { x: -0.2, y: -0.3 }, { x: 0.15, y: 0 }, { x: -0.2, y: 0.3 }]} />
        <silkscreenpath route={[{ x: 0.2, y: 0.3 }, { x: 0.2, y: -0.3 }]} />
        <silkscreentext text="{NAME}" pcbX={0} pcbY={1.9} anchorAlignment="center" fontSize="0.4mm" />
        <fabricationnotetext text="+" pcbX={-0.92} pcbY={0} anchorAlignment="center" fontSize="0.3mm" />
        <fabricationnotetext text="-" pcbX={0.92} pcbY={0} anchorAlignment="center" fontSize="0.3mm" />
        <courtyardrect pcbX={0} pcbY={0} width={2.96} height={1.46} />
      </footprint>
    }
    cadModel={{
      objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C2286.obj?uuid=0da0275bf7a84667bce8747a921fb9e3",
      stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C2286.step?uuid=0da0275bf7a84667bce8747a921fb9e3",
      pcbRotationOffset: 180, // library model has its anode on the right
      modelOriginPosition: { x: 0, y: 0, z: -0.01 },
    }}
    {...props}
  />
)
