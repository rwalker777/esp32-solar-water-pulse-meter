import { MAX17048G_T10 } from "./parts/MAX17048G_T10"
import { PowerTrace } from "./parts/PowerTrace"

/**
 * MAX17048 1S fuel gauge (I2C 0x36) and solar panel voltage sense divider.
 */
export const Telemetry = () => (
  <group name="Telemetry" schX={12} schY={-6} pcbX={0} pcbY={0}>
    {/* MAX17048G+T10 (TDFN-8 2x2, LCSC C2682616). Pinout per datasheet:
        1 CTG, 2 CELL, 3 VDD, 4 GND, 5 ALRT, 6 QSTRT, 7 SCL, 8 SDA, EP=GND.
        CTG and QSTRT tied to GND per datasheet; ALRT (open-drain) left unconnected. */}
    <MAX17048G_T10
      name="U_FUEL"
      pcbX={-4.6}
      pcbY={-9.6} pcbRotation={180}
      connections={{
        CTG: "net.GND",
        CELL: "net.VBAT",
        VDD: "net.VBAT",
        GND: "net.GND",
        QSTRT: "net.GND",
        SCL: "net.I2C_SCL",
        SDA: "net.I2C_SDA",
        EP: "net.GND",
      }}
    />
    <capacitor name="C_FUEL" capacitance="100nF" footprint="0603"
      pcbX={-6.2} pcbY={-6.6} pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />
    {/* VBAT feed (uA): C_MPPT_OUT + -> down x=0.14 -> y=-7.6 -> CELL, and on to C_FUEL (above-left of U_FUEL).
        Sits in the pocket above the J_GPIO 3V3 run and left of the LDO -> XIAO 3V3 diagonal,
        so no power trace crosses another. Rotated 180 so CELL/VDD face the feed. */}
    <PowerTrace from=".U_FUEL > .CELL" fromFrame={[-4.6, -9.6, 180]} to=".C_MPPT_OUT > .pin1"
      via={[[-4.35, -7.6], [-1.0, -7.6], [0.14, -6.6]]} width="0.3mm" />
    <PowerTrace from=".C_FUEL > .pin1" fromFrame={[-6.2, -6.6, 0]} to=".U_FUEL > .CELL"
      via={[[-7.03, -7.6], [-4.35, -7.6]]} width="0.3mm" />
    <PowerTrace from=".U_FUEL > .VDD" fromFrame={[-4.6, -9.6, 180]} to=".U_FUEL > .CELL"
      via={[]} width="0.2mm" />

    {/* Solar voltage sense -> J_ADC_SEL jumper cap -> XIAO D0 (default) or D2: 1M / 110k -> 21V Voc gives 2.08V at the ADC.
        The divider sits on VSOLAR (panel side of the CN3791) which is fully isolated
        from the battery at night, so it costs no battery current. It sits under the MPPT
        cluster, tapping the same short VSOLAR feed as R_MPPT1; C_SOLAR_ADC (100nF) is at the
        divider, so the SOLAR_ADC run to the jumper is low-impedance. */}
    <resistor name="R_SOLAR_TOP" resistance="1M" footprint="0603"
      pcbX={-16} pcbY={-6} pcbRotation={0}
      connections={{ pin1: "net.VSOLAR", pin2: "net.SOLAR_ADC" }} />
    <resistor name="R_SOLAR_BOT" resistance="110k" footprint="0603"
      pcbX={-12.8} pcbY={-6} pcbRotation={0}
      connections={{ pin1: "net.SOLAR_ADC", pin2: "net.GND" }} />
    <capacitor name="C_SOLAR_ADC" capacitance="100nF" footprint="0603"
      pcbX={-9.6} pcbY={-6} pcbRotation={0}
      connections={{ pin1: "net.SOLAR_ADC", pin2: "net.GND" }} />
  </group>
)
