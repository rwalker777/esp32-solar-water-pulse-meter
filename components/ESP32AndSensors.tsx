import { PowerTrace } from "./parts/PowerTrace"
import { A_1N4148WS } from "./parts/A_1N4148WS"

/**
 * Seeed XIAO ESP32-C6 socket, reed-switch pulse input, shared I2C bus headers and
 * spare GPIO breakout.
 *
 * XIAO pinout (top view, USB-C up):
 *   left  column: D0/GPIO0, D1/GPIO1, D2/GPIO2, D3/GPIO21, D4/GPIO22(SDA), D5/GPIO23(SCL), D6/GPIO16
 *   right column: 5V, GND, 3V3, D10/GPIO18, D9/GPIO20, D8/GPIO19, D7/GPIO17
 * The XIAO is mounted with its USB-C facing the bottom board edge (y-), i.e. rotated
 * 180 degrees, so its "left" column (J_XIAO_L) lands at x = +7.62 and its "right"
 * column (J_XIAO_R) at x = -7.62. Pin 1 of both headers is at the USB end.
 * Row spacing is 15.24mm (0.6"), per Seeed's XIAO-ESP32-C6-DIP footprint (holes at +-7.62mm).
 * 17.78mm is the module's outer width, not its pin spacing.
 * Powered only through 3V3; 5V and the bottom BAT pads are left unconnected.
 */
const XIAO_X = 7.62 // 15.24mm row spacing / 2
const XIAO_Y = -18 // header centre

/** Silkscreen pin labels for a vertical 2.54mm header, pin 1 at y0, increasing +Y. */
const PinLabels = (props: {
  x: number
  y0: number
  labels: string[]
  align: "center_left" | "center_right"
}) => (
  <>
    {props.labels.map((t, i) => (
      <silkscreentext key={i} text={t} pcbX={props.x} pcbY={props.y0 + i * 2.54} fontSize="0.7mm"
        anchorAlignment={props.align} />
    ))}
  </>
)

export const ESP32AndSensors = () => (
  <group name="ESP32AndSensors" schX={0} schY={4} pcbX={0} pcbY={0}>
    <pinheader
      name="J_XIAO_L" schX={0} schY={2}
      pinCount={7}
      pitch="2.54mm"
      gender="female"
      pcbX={XIAO_X}
      pcbY={XIAO_Y}
      pcbRotation={90}
      pinLabels={{
        pin1: "GPIO0_D0",
        pin2: "GPIO1_D1",
        pin3: "GPIO2_D2",
        pin4: "GPIO21_D3",
        pin5: "GPIO22_SDA",
        pin6: "GPIO23_SCL",
        pin7: "GPIO16_D6",
      }}
      connections={{
        pin1: "net.D0",
        pin2: "net.PULSE_SIG",
        pin3: "net.D2",
        pin4: "net.D3",
        pin5: "net.I2C_SDA",
        pin6: "net.I2C_SCL",
        pin7: "net.D6",
      }}
    />
    <pinheader
      name="J_XIAO_R" schX={0} schY={-1.6} schFacingDirection="right"
      pinCount={7}
      pitch="2.54mm"
      gender="female"
      pcbX={-XIAO_X}
      pcbY={XIAO_Y}
      pcbRotation={90}
      pinLabels={{
        pin1: "V5_NC",
        pin2: "GND",
        pin3: "V3V3",
        pin4: "GPIO18_D10",
        pin5: "GPIO20_D9",
        pin6: "GPIO19_D8",
        pin7: "GPIO17_D7",
      }}
      connections={{
        pin2: "net.GND",
        pin3: "net.VCC_3V3",
        pin4: "net.D10",
        pin5: "net.D9",
        pin6: "net.D8",
        pin7: "net.D7",
      }}
      pinAttributes={{ V5_NC: { doNotConnect: true } }}
    />
    <silkscreentext text="XIAO USB-C" pcbX={0} pcbY={-28.2} fontSize="1mm" />
    <silkscreenpath
      route={[
        { x: -1, y: -29.2 },
        { x: 0, y: -30.4 },
        { x: 1, y: -29.2 },
      ]}
    />

    {/* Shared I2C pull-ups (single pair for the whole bus) */}
    <resistor name="R_SDA" schX={-2.8} schY={4.2} schOrientation="vertical" resistance="4.7k" footprint="0603"
      pcbX={16.5} pcbY={-14} pcbRotation={270}
      connections={{ pin1: "net.VCC_3V3", pin2: "net.I2C_SDA" }} />
    <resistor name="R_SCL" schX={-1.2} schY={4.2} schOrientation="vertical" resistance="4.7k" footprint="0603"
      pcbX={18.5} pcbY={-14} pcbRotation={270}
      connections={{ pin1: "net.VCC_3V3", pin2: "net.I2C_SCL" }} />

    {/* 3V3 feed to the pull-ups, hand-routed 0.5mm from C_LDO_OUT right to x=17.5, then down
        past the right of J_ADC_SEL. Pull-up pin1 = 3V3 faces up. */}
    <PowerTrace from=".C_LDO_OUT > .pin1" fromFrame={[16.2, -1, 90]} to=".R_SDA > .pin1"
      via={[[17.5, -1.91], [17.5, -11.8], [16.5, -11.8]]} width="0.5mm" />
    <PowerTrace from=".R_SCL > .pin1" fromFrame={[18.5, -14, 270]} to=".R_SDA > .pin1"
      via={[[18.5, -11.8], [16.5, -11.8]]} width="0.5mm" />

    {/* Reed switch input (field-proven isolated topology, values scaled for low sleep current):
          3V3 -R_METER 100k- PULSE_LINE (meter side, J_PULSE) -C_PULSE 100nF- GND   (tau = 10ms)
          3V3 -R_PULSE 1M- PULSE_SIG (D1)
          D_PULSE 1N4148WS: anode PULSE_SIG, cathode PULSE_LINE
        Reed closed -> PULSE_LINE 0V -> D1 pulled to ~0.6V (low). Bounce re-opens barely recharge C.
        The diode blocks positive cable transients from D1. Parked magnet costs ~36uA total (R_METER 33uA + R_PULSE 3.3uA).
        C_PULSE is 0805 so it can be raised to 1uF (100ms) for coarse meters; keep 100nF for 0.1 L/pulse.
        D1 is RTC/LP-capable (deep-sleep wake, LP-core readable) on every supported XIAO / QT Py board. */}
    <resistor name="R_PULSE" schX={2.4} schY={3.4} schOrientation="vertical" resistance="1M" footprint="0603"
      pcbX={16.5} pcbY={-25} pcbRotation={90}
      connections={{ pin1: "net.VCC_3V3", pin2: "net.PULSE_SIG" }} />
    <A_1N4148WS name="D_PULSE" schX={3.4} schY={2.4} schOrientation="pos_left" pcbX={18.5} pcbY={-27.9} pcbRotation={180}
      connections={{ anode: "net.PULSE_SIG", cathode: "net.PULSE_LINE" }} />
    <capacitor name="C_PULSE" schX={4.8} schY={1.2} schOrientation="vertical" capacitance="100nF" footprint="0805"
      pcbX={19.6} pcbY={-25} pcbRotation={90}
      connections={{ pin1: "net.PULSE_LINE", pin2: "net.GND" }} />
    <resistor name="R_METER" schX={4.8} schY={3.4} schOrientation="vertical" resistance="100k" footprint="0603"
      pcbX={24.1} pcbY={-25} pcbRotation={270}
      connections={{ pin1: "net.VCC_3V3", pin2: "net.PULSE_LINE" }} />
    {/* PULSE_LINE hand-routed: J_PULSE pin1 -> straight up to D_PULSE cathode; C_PULSE -> R_METER (bottom pin).
        The short cathode -> C_PULSE hop is autorouted (keeps the GND escapes around it clean). */}
    <PowerTrace from=".J_PULSE > .pin1" fromFrame={[20.94, -30.7, 0]} to=".D_PULSE > .cathode"
      width="0.3mm" />
    {/* Pulse-cable GND return: J_PULSE pin2 -> right, up x=25 (right of R_METER) -> J_I2C_1 GND.
        Without it the autorouter forces a GND trace along the bottom edge under the pulse line. */}
    <PowerTrace from=".J_PULSE > .pin2" fromFrame={[20.94, -30.7, 0]} to=".J_I2C_1 > .pin2"
      via={[[22.21, -29.6], [25.0, -29.6], [25.0, -21.2], [26.8, -21.2]]} width="0.3mm" />
    <PowerTrace from=".C_PULSE > .pin1" fromFrame={[19.6, -25, 90]} to=".R_METER > .pin2"
      via={[[19.6, -25.86], [24.1, -25.86]]} width="0.3mm" />
    {/* C_PULSE GND: up and right above R_METER onto the x=25 GND run (left to the autorouter it
        hugged the bottom board edge) */}
    <PowerTrace from=".C_PULSE > .pin2" fromFrame={[19.6, -25, 90]} to=".J_I2C_1 > .pin2"
      via={[[19.6, -23.2], [25.0, -23.2], [25.0, -21.2], [26.8, -21.2]]} width="0.3mm" />

    {/* Solar ADC select: 1x3 2.54mm header + jumper cap (shunt), centre pin = SOLAR_ADC divider.
        Sits above the XIAO (outside the module outline, cap reachable with the XIAO fitted). The
        divider and its 100nF sit under the MPPT cluster, so only the low-impedance SOLAR_ADC run comes here.
        Default cap on pins 2-3 = D0 (ADC1 on XIAO C6/C3/S3/C5 and QT Py C3; marked by the silkscreen bar).
        Move the cap to pins 1-2 = D2 for a QT Py ESP32-S2/S3 (their D0 is ADC2). */}
    <pinheader
      name="J_ADC_SEL" schX={-6} schY={-1.2}
      pinCount={3}
      pitch="2.54mm"
      gender="male"
      pcbX={12.5}
      pcbY={-6.7}
      pcbRotation={0}
      pinLabels={{ pin1: "D2", pin2: "SOLAR_ADC", pin3: "D0" }}
      connections={{ pin1: "net.D2", pin2: "net.SOLAR_ADC", pin3: "net.D0" }}
    />
    <silkscreentext text="D2" pcbX={9.96} pcbY={-8.2} fontSize="0.7mm" />
    <silkscreentext text="ADC" pcbX={12.5} pcbY={-8.2} fontSize="0.7mm" />
    <silkscreentext text="D0" pcbX={15.04} pcbY={-8.2} fontSize="0.7mm" />
    {/* default-position bar under ADC + D0 */}
    <silkscreenpath route={[{ x: 11.8, y: -8.8 }, { x: 11.8, y: -9.1 }, { x: 15.7, y: -9.1 }, { x: 15.7, y: -8.8 }]} />
    {/* Pulse input on the bottom edge (clear of the bottom-right mounting hole); two shared I2C
        headers on the right edge (straight, male).
        I2C order from the USB-C end: SDA, SCL, GND, 3V3 (pin4..pin1), matching common AHT20/AHT30/BMP280 modules. */}
    <pinheader
      name="J_PULSE" schX={6.4} schY={2.4} schFacingDirection="left"
      pinCount={2}
      pitch="2.54mm"
      gender="male"
      pcbX={20.94}
      pcbY={-30.7}
      pcbRotation={0}
      pinLabels={{ pin1: "PULSE_LINE", pin2: "GND" }}
      connections={{ pin1: "net.PULSE_LINE", pin2: "net.GND" }}
    />
    <pinheader
      name="J_I2C_1" schX={-6} schY={3}
      pinCount={4}
      pitch="2.54mm"
      gender="male"
      pcbX={28}
      pcbY={-18.5}
      pcbRotation={90}
      pinLabels={{ pin1: "V3V3", pin2: "GND", pin3: "SCL", pin4: "SDA" }}
      connections={{
        pin1: "net.VCC_3V3",
        pin2: "net.GND",
        pin3: "net.I2C_SCL",
        pin4: "net.I2C_SDA",
      }}
    />
    <pinheader
      name="J_I2C_2" schX={-6} schY={1}
      pinCount={4}
      pitch="2.54mm"
      gender="male"
      pcbX={28}
      pcbY={-5.5}
      pcbRotation={90}
      pinLabels={{ pin1: "V3V3", pin2: "GND", pin3: "SCL", pin4: "SDA" }}
      connections={{
        pin1: "net.VCC_3V3",
        pin2: "net.GND",
        pin3: "net.I2C_SCL",
        pin4: "net.I2C_SDA",
      }}
    />

    {/* Router hint: with 0.6mm vias the autorouter dropped an SCL via 0.04mm from J_I2C_2's 3V3 pad
        (29.09, -8.61). This bottom-layer keepout (clear of the pad edge at x=28.75) pushes that via
        clear. A hand-routed SCL link here made the autorouter's fallback fail on an unrelated fixed
        route, so SCL stays autorouted. */}
    <keepout shape="circle" radius="0.5mm" layers={["bottom"]} pcbX={29.3} pcbY={-8.6} />
    {/* Router hint: after the TP4056 thermal vias changed the solve, the autorouted VBAT tie (C_UVLO
        -> temperature guard) put its layer-change via at (-16.77, -20.68), 0.035mm from the D3 trace.
        This keepout (open board; nearest pads are R_THH at y=-23.4) moves that via elsewhere. */}
    <keepout shape="circle" radius="0.5mm" layers={["top", "bottom"]} pcbX={-16.8} pcbY={-20.7} />

    {/* Custom pin labels beside each header row (inboard side, away from the board edge) */}
    <PinLabels x={25.9} align="center_right" y0={-22.31} labels={["3V3", "GND", "SCL", "SDA"]} />
    <PinLabels x={25.9} align="center_right" y0={-9.31} labels={["3V3", "GND", "SCL", "SDA"]} />
    <PinLabels x={-25.9} align="center_left" y0={-23.16}
      labels={["D3", "D6", "D7", "D8", "D9", "D10", "3V3", "GND"]} />
    {/* Left board edge: spare XIAO pins, labelled with board-independent D-numbers.
        D0/D2 are not repeated here: both are reachable on the J_ADC_SEL header (the one without the cap is free). */}
    <pinheader
      name="J_GPIO" schX={3} schY={-1.8}
      pinCount={8}
      pitch="2.54mm"
      gender="male"
      pcbX={-28}
      pcbY={-14.27}
      supplierPartNumbers={{ jlcpcb: ["C358689"] }}
      pcbRotation={90}
      pinLabels={{
        pin1: "D3",
        pin2: "D6",
        pin3: "D7",
        pin4: "D8",
        pin5: "D9",
        pin6: "D10",
        pin7: "V3V3",
        pin8: "GND",
      }}
      connections={{
        pin1: "net.D3",
        pin2: "net.D6",
        pin3: "net.D7",
        pin4: "net.D8",
        pin5: "net.D9",
        pin6: "net.D10",
        pin7: "net.VCC_3V3",
        pin8: "net.GND",
      }}
    />
  </group>
)
