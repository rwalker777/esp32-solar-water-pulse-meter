import { MpptCharger } from "./components/MpptCharger"
import { BatteryPower } from "./components/BatteryPower"
import { Telemetry } from "./components/Telemetry"
import { ESP32AndSensors } from "./components/ESP32AndSensors"

/**
 * Trace widths (1oz outer copper):
 *   1.0mm  -> up to ~2A charge paths (solar buck, USB buck, battery, protection FETs)
 *   0.5mm  -> 3V3 rail (ESP32-C6 Wi-Fi bursts ~350mA)
 *   default (0.15mm) for signals
 */
export default () => (
  <board width="65mm" height="65mm" autorouter="auto">
    <net name="VSOLAR" isPowerNet nominalTraceWidth="1mm" />
    <net name="SOLAR_IN" isPowerNet nominalTraceWidth="1mm" />
    <net name="MPPT_QD" isPowerNet nominalTraceWidth="1mm" />
    <net name="MPPT_SW" isPowerNet nominalTraceWidth="1mm" />
    {/* MPPT_CSP: the 2A path L_BUCK->R_CS is hand-routed; the rest is the thin Kelvin sense line to U_MPPT */}
    <net name="VBAT" isPowerNet nominalTraceWidth="1mm" />
    <net name="USB_BAT" isPowerNet nominalTraceWidth="1mm" />
    <net name="BATT_NEG" isPowerNet nominalTraceWidth="1mm" />
    <net name="VBUS" isPowerNet nominalTraceWidth="1mm" />
    <net name="USB_SW" isPowerNet nominalTraceWidth="1mm" />
    <net name="GND" isGroundNet nominalTraceWidth="1mm" />
    <net name="VCC_3V3" isPowerNet nominalTraceWidth="0.5mm" />

    <MpptCharger />
    <BatteryPower />
    <Telemetry />
    <ESP32AndSensors />

    {/* Solid bottom GND pour (SPEC manufacturing rule) + top GND pour so top-side
        power-return pads (D_BUCK, Q_PROT.S2, IP2312 EP, caps) tie straight into copper */}
    <copperpour connectsTo="net.GND" layer="bottom" />
    <copperpour connectsTo="net.GND" layer="top" />
  </board>
)
