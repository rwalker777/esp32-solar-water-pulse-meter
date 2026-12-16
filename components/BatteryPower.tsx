import { S2B_PH_K_S } from "./parts/S2B_PH_K_S"
import { ScrewTerminal2P } from "./parts/ScrewTerminal2P"
import { DW01A } from "./parts/DW01A"
import { FS8205A } from "./parts/FS8205A"
import { TYPE_C_6P } from "./parts/TYPE_C_6P"
import { TP4056_42_ESOP8 } from "./parts/TP4056_42_ESOP8"
import { SSP61CC3302MR } from "./parts/SSP61CC3302MR"
import { RT9080_33GJ5 } from "./parts/RT9080_33GJ5"
import { PowerTrace } from "./parts/PowerTrace"
import { A_1N4148WS } from "./parts/A_1N4148WS"

/**
 * Battery pack connection, 1S protection, USB-C backup charger, UVLO and 3V3 LDO.
 *
 * Power nets:
 *   VBAT      - cell positive (B_POS), shared by both chargers, fuel gauge, UVLO, LDO
 *   BATT_NEG  - cell negative (B_NEG), only on the battery side of the protection FETs
 *   GND       - board ground (protected "P-" side of the FETs); copper pour net
 *   VBUS      - USB-C 5V
 *   VCC_3V3   - LDO output feeding the XIAO 3V3 pin
 */
export const BatteryPower = () => (
  <group name="BatteryPower" schX={0} schY={0} pcbX={0} pcbY={0}>
    {/* 1S 18650 parallel pack: board-edge 5.08mm screw terminal, wire entry facing y+ */}
    <ScrewTerminal2P
      name="J_BATT" schX={-12} schY={0.8}
      pin1Label="B_POS"
      pin2Label="B_NEG"
      silkMarks={["+", "-"]}
      silkTitle="BATT"
      pcbX={6}
      pcbY={19.6}
      connections={{ B_POS: "net.VBAT", B_NEG: "net.BATT_NEG" }}
    />

    {/* ---------------- 1S protection: DW01A + FS8205A (U_PROT / Q_PROT) ----------------
        OD -> discharge FET (G1, S1 at BATT_NEG), OC -> charge FET (G2, S2 at GND/P-).
        Over-discharge 2.5V, over-charge 4.3V, over-current 150mV across the FET pair. */}
    <DW01A
      name="U_PROT" schX={-2} schY={0}
      pcbX={20}
      pcbY={21} pcbRotation={0}
      connections={{
        VCC: "net.PROT_VCC",
        GND: "net.BATT_NEG",
        OD: "net.PROT_OD",
        OC: "net.PROT_OC",
        VM: "net.PROT_VM",
        TD: "net.BATT_NEG",
      }}
    />
    {/* Decoupling must be < 1.0mm from U_PROT VCC/GND (SPEC DRC rule) */}
    <capacitor name="C_PROT" schX={1.2} schY={-1.2} schOrientation="vertical" capacitance="100nF" footprint="0603"
      pcbX={20} pcbY={17.9} pcbRotation={0}
      connections={{ pin1: "net.PROT_VCC", pin2: "net.BATT_NEG" }} />
    <resistor name="R_PROT_VCC" schX={1.2} schY={1.4} schOrientation="vertical" resistance="100" footprint="0603"
      pcbX={23.5} pcbY={21} pcbRotation={90}
      connections={{ pin1: "net.VBAT", pin2: "net.PROT_VCC" }} />
    <resistor name="R_PROT_VM" schX={-4} schY={-1.4} schOrientation="vertical" resistance="1k" footprint="0603"
      pcbX={15.5} pcbY={17.9} pcbRotation={0}
      connections={{ pin1: "net.PROT_VM", pin2: "net.GND" }} />
    <FS8205A
      name="Q_PROT" schX={-6} schY={0}
      pcbX={15.5}
      pcbY={21} pcbRotation={180}
      connections={{
        S1: "net.BATT_NEG",
        G1: "net.PROT_OD",
        S2: "net.GND",
        G2: "net.PROT_OC",
      }}
    />

    {/* ---------------- USB-C backup charger: TP4056 linear, 500mA ----------------
        6-pin power-only USB-C receptacle. 5.1k Rd on CC1/CC2 lets any USB-C charger
        supply 5V (default USB power is enough for 500mA).
        Shell front face at x = pcbX + 4.9 = 32.5: flush with the board edge (32.5). allowOffBoard
        keeps the edge-touching body from tripping the outside-board check. */}
    <TYPE_C_6P
      name="J_USBC" schX={-11} schY={5}
      pcbX={27.6}
      pcbY={7.9}
      pcbRotation={90}
      allowOffBoard
      connections={{
        VBUS1: "net.VBUS",
        VBUS2: "net.VBUS",
        GND1: "net.GND",
        GND2: "net.GND",
        EH: "net.GND",
        CC1: "net.USB_CC1",
        CC2: "net.USB_CC2",
      }}
    />
    <resistor name="R_CC1" schX={-13.2} schY={3.4} schOrientation="vertical" resistance="5.1k" footprint="0603"
      pcbX={23.6} pcbY={6.2} pcbRotation={270}
      connections={{ pin1: "net.USB_CC1", pin2: "net.GND" }} />
    <resistor name="R_CC2" schX={-8.6} schY={3.8} schOrientation="vertical" resistance="5.1k" footprint="0603"
      pcbX={22} pcbY={7.2} pcbRotation={270}
      connections={{ pin1: "net.USB_CC2", pin2: "net.GND" }} />

    {/* TP4056 linear Li-ion charger (ESOP-8, LCSC C16581, JLC basic part).
        IBAT = 1200 / R_PROG = 1200 / 2.4k = 500mA. 4.2V +-1%, C/10 termination, thermal
        regulation at 120C. Battery drain with VBUS absent ~1uA (sleep mode), so no
        battery-side disconnect is needed. TEMP to GND disables the NTC input. CE is pulled up
        to VBUS (R_CE) so the battery-temperature guard can pull it low (D_INH_CE). CHRG drives
        the USB-charging LED; STDBY is unused. */}
    <TP4056_42_ESOP8
      name="U_USB_CHG" schX={0.5} schY={5}
      pcbX={16}
      pcbY={7.5}
      pcbRotation={90}
      connections={{
        TEMP: "net.GND",
        PROG: "net.USB_PROG",
        GND: "net.GND",
        VCC: "net.VBUS",
        BAT: "net.VBAT",
        CE: "net.USB_CE",
        N_CHRG: "net.USB_CHRG_N",
        EP: "net.GND",
      }}
    />
    <resistor name="R_PROG" schX={-2} schY={6.6} schOrientation="vertical" resistance="2.4k" footprint="0603"
      pcbX={20.4} pcbY={3} pcbRotation={270}
      connections={{ pin1: "net.USB_PROG", pin2: "net.GND" }} />
    {/* Input: 10uF at VCC + 2R/10uF RC snubber against hot-plug ringing (TP4056 VCC abs max 8V) */}
    <capacitor name="C_USB_IN" schX={-6.8} schY={4.4} schOrientation="vertical" capacitance="10uF" maxVoltageRating="25V" footprint="0805"
      maxDecouplingTraceLength="15mm"
      pcbX={21.3} pcbY={11.1} pcbRotation={90}
      connections={{ pin1: "net.VBUS", pin2: "net.GND" }} />
    <resistor name="R_USB_SNUB" schX={-5.2} schY={5} schOrientation="vertical" resistance="2" footprint="0603"
      pcbX={23.4} pcbY={11.2} pcbRotation={90}
      connections={{ pin1: "net.VBUS", pin2: "net.USB_SNUB" }} />
    <capacitor name="C_USB_SNUB" schX={-5.2} schY={3.6} schOrientation="vertical" capacitance="10uF" maxVoltageRating="25V" footprint="0805"
      pcbX={23.4} pcbY={14.6} pcbRotation={90}
      connections={{ pin1: "net.USB_SNUB", pin2: "net.GND" }} />
    {/* CE pull-up: the battery-temperature guard (BatteryTemp.tsx) pulls CE low through D_INH_CE
        to stop USB charging when the pack is too cold or too hot */}
    <resistor name="R_CE" schX={2.6} schY={6.6} schOrientation="vertical" resistance="100k" footprint="0603"
      pcbX={10.65} pcbY={5.6} pcbRotation={0}
      connections={{ pin1: "net.VBUS", pin2: "net.USB_CE" }} />
    <A_1N4148WS name="D_INH_CE" schX={3.4} schY={5.1} schOrientation="pos_left" pcbX={5.2} pcbY={6.4} pcbRotation={90}
      connections={{ anode: "net.USB_CE", cathode: "net.CHG_INH" }} />
    {/* USB-charging indicator: red LED from VBUS into the open-drain CHRG pin. Lit only while the
        TP4056 is charging; powered from VBUS, so it never draws battery current. ~3mA. */}
    <resistor name="R_LED" schX={5} schY={3.8} schOrientation="pos_right" resistance="1k" footprint="0603"
      pcbX={7.6} pcbY={7.25} pcbRotation={0}
      connections={{ pin1: "net.VBUS", pin2: "net.USB_LED_A" }} />
    <led name="LED_CHG" schX={3.2} schY={3.8} schOrientation="neg_left" color="red" footprint="0603"
      supplierPartNumbers={{ jlcpcb: ["C2286"] }}
      pcbX={10.65} pcbY={7.25} pcbRotation={0}
      connections={{ anode: "net.USB_LED_A", cathode: "net.USB_CHRG_N" }} />
    <silkscreentext text="CHG" pcbX={10.65} pcbY={8.4} fontSize="0.7mm" />
    {/* Output: 10uF at BAT (datasheet) */}
    <capacitor name="C_USB_BAT" schX={-3.4} schY={4.4} schOrientation="vertical" capacitance="10uF" maxVoltageRating="10V" footprint="0805"
      pcbX={10.5} pcbY={11} pcbRotation={90}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />

    {/* ---------------- Hardware UVLO + 3V3 LDO ----------------
        SSP61CC3302MR CMOS-output detector: output low below 3.30V (falling), releases at
        ~3.47V (5% hysteresis) -> drives RT9080 EN directly. Solar recovery is automatic. */}
    <SSP61CC3302MR
      name="U_UVLO" schX={-9} schY={-5}
      pcbX={7.5}
      pcbY={-1} pcbRotation={0}
      connections={{ VIN: "net.VBAT", GND: "net.GND", VOUT: "net.LDO_EN" }}
    />
    <capacitor name="C_UVLO" schX={-6.8} schY={-5.6} schOrientation="vertical" capacitance="100nF" footprint="0603" maxDecouplingTraceLength="5mm"
      pcbX={7.5} pcbY={-3.9} pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />
    {/* RT9080-33GJ5: 600mA, 2uA Iq, 0.31V dropout @600mA */}
    <RT9080_33GJ5
      name="U_LDO" schX={-2} schY={-5}
      pcbX={12.5}
      pcbY={-1} pcbRotation={180}
      connections={{
        VIN: "net.VBAT",
        GND: "net.GND",
        EN: "net.LDO_EN",
        VOUT: "net.VCC_3V3",
      }}
    />
    <capacitor name="C_LDO_IN" schX={-4.6} schY={-6} schOrientation="vertical" capacitance="10uF" maxVoltageRating="10V" footprint="0805"
      pcbX={12.5} pcbY={2.5} pcbRotation={180}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />
    <capacitor name="C_LDO_OUT" schX={0.6} schY={-5.6} schOrientation="vertical" capacitance="22uF" maxVoltageRating="10V" footprint="0805" maxDecouplingTraceLength="30mm"
      pcbX={16.2} pcbY={-1} pcbRotation={90}
      connections={{ pin1: "net.VCC_3V3", pin2: "net.GND" }} />


    {/* ---------------- Hand-routed power paths (top layer) ----------------
        Autorouter does not reliably honor trace width, so the USB-C charge path, the
        battery connection and the 3V3 rail are drawn explicitly. Coordinates are absolute board mm. */}
    {/* VBUS: VBUS1 -> link under the connector shell (x=27.1, outboard of the CC pads) -> VBUS2 ->
        straight left at y=9.4 to the TP4056 VCC pin. CC1/CC2 escape left below this run. */}
    <PowerTrace from=".J_USBC > .VBUS1" fromFrame={[27.6, 7.9, 90]} to=".J_USBC > .VBUS2"
      via={[[27.1, 6.4], [27.1, 9.4]]} width="0.6mm" />
    <PowerTrace from=".J_USBC > .VBUS2" fromFrame={[27.6, 7.9, 90]} to=".U_USB_CHG > .VCC"
      via={[]} width="0.6mm" />
    <PowerTrace from=".C_USB_IN > .pin1" fromFrame={[21.3, 11.1, 90]} to=".U_USB_CHG > .VCC"
      via={[[21.3, 9.4]]} width="0.6mm" />
    <PowerTrace from=".R_USB_SNUB > .pin1" fromFrame={[23.4, 11.2, 90]} to=".J_USBC > .VBUS2"
      via={[[23.4, 9.4]]} width="0.5mm" />
    <PowerTrace from=".R_USB_SNUB > .pin2" fromFrame={[23.4, 11.2, 90]} to=".C_USB_SNUB > .pin1"
      via={[]} width="0.5mm" />
    {/* CC1/CC2 -> 5.1k pull-downs between the charger and the connector */}
    <PowerTrace from=".J_USBC > .CC1" fromFrame={[27.6, 7.9, 90]} to=".R_CC1 > .pin1"
      via={[[23.6, 7.4]]} width="0.25mm" />
    <PowerTrace from=".J_USBC > .CC2" fromFrame={[27.6, 7.9, 90]} to=".R_CC2 > .pin1"
      via={[[22, 8.4]]} width="0.25mm" />
    {/* VBUS feed to the pocket left of the charger (R_LED, R_CE): from VCC along the VCC edge at
        y=9.55, down the gap between the left pin row and the exposed pad (x=14.25, >=0.3mm from
        the pad), then left at y=4.75 under the CE pad */}
    <PowerTrace from=".R_LED > .pin1" fromFrame={[7.6, 7.25, 0]} to=".U_USB_CHG > .VCC"
      via={[[6.78, 4.75], [14.25, 4.75], [14.25, 9.55], [18.31, 9.55]]} width="0.25mm" />
    <PowerTrace from=".R_CE > .pin1" fromFrame={[10.65, 5.6, 0]} to=".R_LED > .pin1"
      via={[[9.83, 4.75], [6.78, 4.75]]} width="0.25mm" />
    <PowerTrace from=".R_CE > .pin2" fromFrame={[10.65, 5.6, 0]} to=".U_USB_CHG > .CE"
      via={[]} width="0.25mm" />
    <PowerTrace from=".LED_CHG > .cathode" fromFrame={[10.65, 7.25, 0]} to=".U_USB_CHG > .N_CHRG"
      via={[]} width="0.25mm" />
    <PowerTrace from=".R_LED > .pin2" fromFrame={[7.6, 7.25, 0]} to=".LED_CHG > .anode"
      via={[]} width="0.25mm" />
    {/* PROG -> right of the TEMP pad -> R_PROG; TEMP and GND pins -> exposed pad */}
    <PowerTrace from=".U_USB_CHG > .PROG" fromFrame={[16, 7.5, 90]} to=".R_PROG > .pin1"
      via={[[20.4, 6.87]]} width="0.25mm" />
    <PowerTrace from=".U_USB_CHG > .TEMP" fromFrame={[16, 7.5, 90]} to=".U_USB_CHG > .EP"
      via={[[16.5, 5.6]]} width="0.3mm" />
    <PowerTrace from=".U_USB_CHG > .GND" fromFrame={[16, 7.5, 90]} to=".U_USB_CHG > .EP"
      via={[]} width="0.3mm" />
    {/* Charger output: BAT -> left at y=9.4 (C_USB_BAT taps it) -> VBAT bus (x=4) -> J_BATT B+ */}
    <PowerTrace from=".U_USB_CHG > .BAT" fromFrame={[16, 7.5, 90]} to=".J_BATT > .B_POS"
      via={[[4, 9.4], [4, 17.8], [3.46, 17.8]]} width="0.8mm" />
    <PowerTrace from=".C_USB_BAT > .pin1" fromFrame={[10.5, 11, 90]} to=".U_USB_CHG > .BAT"
      via={[[10.5, 9.4]]} width="0.6mm" />

    {/* VBAT taps for the LDO (through C_LDO_IN, y=3.9 run) and the UVLO (y=-1, the bottom of the bus) */}
    <PowerTrace from=".U_LDO > .VIN" fromFrame={[12.5, -1, 180]} to=".J_BATT > .B_POS"
      via={[[13.45, 3.9], [4, 3.9], [4, 17.8], [3.46, 17.8]]} width="0.5mm" />
    <PowerTrace from=".U_UVLO > .VIN" fromFrame={[7.5, -1, 0]} to=".J_BATT > .B_POS"
      via={[[4, -1], [4, 17.8], [3.46, 17.8]]} width="0.4mm" />
    {/* UVLO cluster: C_UVLO -> UVLO VIN; UVLO output -> LDO EN (x=10.2, between the two ICs) */}
    <PowerTrace from=".C_UVLO > .pin1" fromFrame={[7.5, -3.9, 0]} to=".U_UVLO > .VIN"
      via={[[6.26, -3.5]]} width="0.3mm" />
    <PowerTrace from=".U_UVLO > .VOUT" fromFrame={[7.5, -1, 0]} to=".U_LDO > .EN"
      via={[[10.2, -1.95], [10.2, 0.15]]} width="0.25mm" />
    {/* 3V3 rail: LDO VOUT -> C_LDO_OUT, and a 0.5mm top-layer run to the XIAO 3V3 pin:
        down to y=-5.1 (above J_ADC_SEL), left, then diagonally under the XIAO to x=-3.5 */}
    <PowerTrace from=".C_LDO_OUT > .pin1" fromFrame={[16.2, -1, 90]} to=".U_LDO > .VOUT"
      via={[[16.2, -2.15]]} width="0.5mm" />
    <PowerTrace from=".U_LDO > .VOUT" fromFrame={[12.5, -1, 180]} to=".J_XIAO_R > .V3V3"
      via={[[13.45, -5.1], [3, -5.1], [-3.5, -11.6], [-3.5, -20.54]]} width="0.5mm" />
    {/* 3V3 to J_GPIO: straight left at y=-11.65 between the XIAO D8/D7 pins, joining the LDO -> XIAO run */}
    <PowerTrace from=".J_GPIO > .V3V3" fromFrame={[-28, -14.27, 90]} to=".J_XIAO_R > .V3V3"
      via={[[-26.2, -8.6], [-23.15, -11.65], [-3.5, -11.65], [-3.5, -20.54]]} width="0.4mm" />
    {/* JST PH 2.0 battery plug, in parallel with J_BATT (before the DW01A protection).
        Polarity: pin1 (right) = +, pin2 (left) = -. JST battery-lead polarity is NOT standardized: check every pack.
        Use either J_BATT or J_BATT_JST, never both at once. */}
    <S2B_PH_K_S
      name="J_BATT_JST" schX={-12} schY={-0.8}
      pcbX={-7.75}
      pcbY={17.8}
      pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.BATT_NEG" }}
    />
    <silkscreentext text="+" pcbX={-6.775} pcbY={16} fontSize="1.4mm" />
    <silkscreentext text="-" pcbX={-8.775} pcbY={16} fontSize="1.4mm" />
    <silkscreentext text="JST" pcbX={-11.6} pcbY={16.8} fontSize="0.8mm" />
    {/* JST + -> east along y=17.8 -> J_BATT B+ */}
    <PowerTrace from=".J_BATT_JST > .pin1" fromFrame={[-7.75, 17.8, 0]} to=".J_BATT > .B_POS"
      via={[[3.46, 17.8]]} />
    {/* JST - -> north, over the B+ pad (under the terminal bodies) -> J_BATT B- */}
    <PowerTrace from=".J_BATT_JST > .pin2" fromFrame={[-7.75, 17.8, 0]} to=".J_BATT > .B_NEG"
      via={[[-8.775, 22.1], [8.54, 22.1]]} />
    {/* DW01A supply: VBAT bus (x=4) -> y=16.8 (between the USB charger and the protection parts) -> R_PROT_VCC */}
    <PowerTrace from=".R_PROT_VCC > .pin1" fromFrame={[23.5, 21, 90]} to=".J_BATT > .B_POS"
      via={[[23.5, 16.8], [4, 16.8], [4, 17.8], [3.46, 17.8]]} width="0.3mm" />
    {/* R_PROT_VM GND end -> Q_PROT S2 (P-/GND) directly, keeps the OC gate route clear */}
    <PowerTrace from=".R_PROT_VM > .pin2" fromFrame={[15.5, 17.9, 0]} to=".Q_PROT > .S2"
      via={[[15.3, 19]]} width="0.3mm" />
    {/* Battery negative -> protection FET S1 (charge/discharge current flows here) */}
    <PowerTrace from=".J_BATT > .B_NEG" fromFrame={[6, 19.6, 0]} to=".Q_PROT > .S1"
      via={[[11.8, 19.6], [11.8, 21.95]]} />
    {/* DW01A GND (uA) -> Q_PROT S1 (BATT_NEG), over the top of the FET at y=23.0 (1.35mm copper-to-edge).
        Left to the autorouter it went 1mm wide along y=24, with its copper on the board edge. */}
    <PowerTrace from=".U_PROT > .GND" fromFrame={[20, 21, 0]} to=".Q_PROT > .S1"
      via={[[19.05, 23.0], [14.15, 23.0]]} width="0.3mm" />
  </group>
)
