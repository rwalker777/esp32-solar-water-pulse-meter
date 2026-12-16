import { MpptCharger } from "./components/MpptCharger"
import { BatteryPower } from "./components/BatteryPower"
import { Telemetry } from "./components/Telemetry"
import { ESP32AndSensors } from "./components/ESP32AndSensors"
import { BatteryTemp } from "./components/BatteryTemp"

/**
 * Trace widths (1oz outer copper):
 *   1.0mm  -> up to ~2A charge paths (solar buck, battery, protection FETs)
 *   0.6-0.8mm -> 500mA USB-C charger path (VBUS, TP4056 BAT)
 *   0.5mm  -> 3V3 rail (ESP32-C6 Wi-Fi bursts ~350mA)
 *   default (0.15mm) for signals
 * Vias: 0.3mm drill / 0.6mm pad (JLCPCB standard, no small-via surcharge; the tscircuit
 * default 0.2/0.3mm is JLC's minimum annular ring and costs extra).
 */
export default () => (
  <board
    outline={[
      { x: -32.5, y: -32.5 },
      { x: 32.5, y: -32.5 },
      { x: 32.5, y: 24.5 },
      { x: -32.5, y: 24.5 },
    ]}
    autorouter="auto"
    routeRemaining
    minViaHoleDiameter="0.3mm"
    minViaPadDiameter="0.6mm"
  >
    <net name="VSOLAR" isPowerNet nominalTraceWidth="1mm" />
    <net name="SOLAR_IN" isPowerNet nominalTraceWidth="1mm" />
    <net name="MPPT_QD" isPowerNet nominalTraceWidth="1mm" />
    <net name="MPPT_SW" isPowerNet nominalTraceWidth="1mm" />
    {/* MPPT_CSP: the 2A path L_BUCK->R_CS is hand-routed; the rest is the thin Kelvin sense line to U_MPPT */}
    <net name="VBAT" isPowerNet nominalTraceWidth="1mm" />
    <net name="BATT_NEG" isPowerNet nominalTraceWidth="1mm" />
    <net name="VBUS" isPowerNet nominalTraceWidth="0.6mm" />
    {/* GND return current flows in the top + bottom pours; autorouted GND traces only tie pads in.
        0.5mm (not 1mm) keeps the router from forcing fat GND traces through the 2mm-pitch
        temperature-guard passives (at 1mm it shorted TH_COLD to GND there). */}
    <net name="GND" isGroundNet nominalTraceWidth="0.5mm" />
    <net name="VCC_3V3" isPowerNet nominalTraceWidth="0.5mm" />

    {/* Schematic: two A4 sheets, every group and part hand-placed (schX/schY, in schematic units of
        9.24mm; an A4 drawing area is ~31 x 21.6 units). Sheets are schematic-only: no PCB effect. */}
    <schematicsheet name="Power">
      <MpptCharger />
      <BatteryPower />
    </schematicsheet>
    <schematicsheet name="Control and sensors">
      <Telemetry />
      <ESP32AndSensors />
      <BatteryTemp />
    </schematicsheet>

    {/* 4x M3 mounting holes (3.2mm NPTH), 3.5mm in from each edge (58 x 50mm pattern).
        6.6mm keepout = M3 washer/standoff footprint: no copper, pour or parts under the screw head. */}
    {[
      [-29, 21],
      [29, 21],
      [-29, -29],
      [29, -29],
    ].flatMap(([x, y], i) => [
      <hole key={`h${i}`} name={`H${i + 1}`} diameter="3.2mm" pcbX={x} pcbY={y} />,
      <keepout key={`k${i}`} shape="circle" radius="3.3mm" layers={["top", "bottom"]} pcbX={x} pcbY={y} />,
    ])}

    {/* Solid bottom GND pour (SPEC manufacturing rule) + top GND pour so top-side
        power-return pads (D_BUCK, Q_PROT.S2, TP4056 EP, caps) tie straight into copper */}
    <copperpour connectsTo="net.GND" layer="bottom" />
    <copperpour connectsTo="net.GND" layer="top" />
  </board>
)
