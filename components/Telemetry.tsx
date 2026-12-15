import { MAX17048G_T10 } from "./parts/MAX17048G_T10"

/**
 * MAX17048 1S fuel gauge (I2C 0x36) and solar panel voltage sense divider.
 */
export const Telemetry = () => (
  <group name="Telemetry" pcbX={0} pcbY={0}>
    {/* MAX17048G+T10 (TDFN-8 2x2, LCSC C2682616). Pinout per datasheet:
        1 CTG, 2 CELL, 3 VDD, 4 GND, 5 ALRT, 6 QSTRT, 7 SCL, 8 SDA, EP=GND.
        CTG and QSTRT tied to GND per datasheet; ALRT (open-drain) left unconnected. */}
    <MAX17048G_T10
      name="U_FUEL"
      pcbX={-5.4}
      pcbY={-13.5} pcbRotation={0}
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
      pcbX={-5.4} pcbY={-16.5} pcbRotation={90}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />

    {/* Solar voltage sense -> J_ADC_SEL jumper cap -> XIAO D0 (default) or D2: 1M / 110k -> 21V Voc gives 2.08V at the ADC.
        The divider sits on VSOLAR (panel side of the CN3791) which is fully isolated
        from the battery at night, so it costs no battery current. */}
    <resistor name="R_SOLAR_TOP" resistance="1M" footprint="0603"
      pcbX={7.9} pcbY={-0.6} pcbRotation={0}
      connections={{ pin1: "net.VSOLAR", pin2: "net.SOLAR_ADC" }} />
    <resistor name="R_SOLAR_BOT" resistance="110k" footprint="0603"
      pcbX={11.1} pcbY={-0.6} pcbRotation={0}
      connections={{ pin1: "net.SOLAR_ADC", pin2: "net.GND" }} />
    <capacitor name="C_SOLAR_ADC" capacitance="100nF" footprint="0603"
      pcbX={14.4} pcbY={-0.6} pcbRotation={0}
      connections={{ pin1: "net.SOLAR_ADC", pin2: "net.GND" }} />
  </group>
)
