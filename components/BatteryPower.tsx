import { S2B_PH_K_S } from "./parts/S2B_PH_K_S"
import { ScrewTerminal2P } from "./parts/ScrewTerminal2P"
import { DW01A } from "./parts/DW01A"
import { FS8205A } from "./parts/FS8205A"
import { TYPE_C_6P } from "./parts/TYPE_C_6P"
import { IP2312U_VSET } from "./parts/IP2312U_VSET"
import { FTC252010S1R0MBCA } from "./parts/FTC252010S1R0MBCA"
import { SSP61CC3302MR } from "./parts/SSP61CC3302MR"
import { RT9080_33GJ5 } from "./parts/RT9080_33GJ5"
import { PowerTrace } from "./parts/PowerTrace"
import { AONR21321 } from "./parts/AONR21321"
import { A_2N7002 } from "./parts/A_2N7002"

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
  <group name="BatteryPower" pcbX={0} pcbY={0}>
    {/* 1S 18650 parallel pack: board-edge 5.08mm screw terminal, wire entry facing y+ */}
    <ScrewTerminal2P
      name="J_BATT"
      pin1Label="B_POS"
      pin2Label="B_NEG"
      silkMarks={["+", "-"]}
      silkTitle="BATT"
      pcbX={6}
      pcbY={27.6}
      connections={{ B_POS: "net.VBAT", B_NEG: "net.BATT_NEG" }}
    />

    {/* ---------------- 1S protection: DW01A + FS8205A (U_PROT / Q_PROT) ----------------
        OD -> discharge FET (G1, S1 at BATT_NEG), OC -> charge FET (G2, S2 at GND/P-).
        Over-discharge 2.5V, over-charge 4.3V, over-current 150mV across the FET pair. */}
    <DW01A
      name="U_PROT"
      pcbX={22.5}
      pcbY={29} pcbRotation={0}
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
    <capacitor name="C_PROT" capacitance="100nF" footprint="0603"
      pcbX={22.5} pcbY={25.9} pcbRotation={0}
      connections={{ pin1: "net.PROT_VCC", pin2: "net.BATT_NEG" }} />
    <resistor name="R_PROT_VCC" resistance="100" footprint="0603"
      pcbX={26} pcbY={29} pcbRotation={90}
      connections={{ pin1: "net.VBAT", pin2: "net.PROT_VCC" }} />
    <resistor name="R_PROT_VM" resistance="1k" footprint="0603"
      pcbX={15.5} pcbY={25.9} pcbRotation={0}
      connections={{ pin1: "net.PROT_VM", pin2: "net.GND" }} />
    <FS8205A
      name="Q_PROT"
      pcbX={15.5}
      pcbY={29} pcbRotation={180}
      connections={{
        S1: "net.BATT_NEG",
        G1: "net.PROT_OD",
        S2: "net.GND",
        G2: "net.PROT_OC",
      }}
    />

    {/* ---------------- USB-C backup charger: 5V/2A ----------------
        6-pin power-only USB-C receptacle (rated 5V/3A). 5.1k Rd on CC1/CC2 lets any
        USB-C charger offer up to 3A at 5V; legacy A-to-C cables may limit to 0.5-1.5A
        and the IP2312 input loop then throttles to hold VIN at 4.5V. */}
    <TYPE_C_6P
      name="J_USBC"
      pcbX={27.2}
      pcbY={12.5}
      pcbRotation={90}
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
    <resistor name="R_CC1" resistance="5.1k" footprint="0603"
      pcbX={23} pcbY={16.5} pcbRotation={90}
      connections={{ pin1: "net.USB_CC1", pin2: "net.GND" }} />
    <resistor name="R_CC2" resistance="5.1k" footprint="0603"
      pcbX={24.3} pcbY={5} pcbRotation={90}
      connections={{ pin1: "net.USB_CC2", pin2: "net.GND" }} />

    {/* IP2312U_VSET synchronous buck charger (ESOP-8, LCSC C605432).
        ICC = 135000 / R_ICHG = 135000 / 68k = 1.99A.  D1 left open => 4.2V cell. */}
    <IP2312U_VSET
      name="U_USB_CHG"
      pcbX={15}
      pcbY={14}
      pcbRotation={180}
      connections={{
        VIN: "net.VBUS",
        SW: "net.USB_SW",
        BAT: "net.USB_BAT",
        ICHG: "net.USB_ICHG",
        NTC: "net.USB_NTC",
        TEST: "net.USB_TEST",
        EP: "net.GND",
      }}
    />
    {/* Input: 10uF close to VIN + datasheet 2R/10uF RC snubber against hot-plug spikes */}
    <capacitor name="C_USB_IN" capacitance="10uF" maxDecouplingTraceLength="15mm" maxVoltageRating="25V" footprint="0805"
      pcbX={18.8} pcbY={7.5} pcbRotation={270}
      connections={{ pin1: "net.VBUS", pin2: "net.GND" }} />
    {/* Datasheet C2: 22uF close to VIN alongside the 10uF (C1) */}
    <capacitor name="C_USB_IN2" capacitance="22uF" maxDecouplingTraceLength="15mm" maxVoltageRating="25V" footprint="0805"
      supplierPartNumbers={{ jlcpcb: ["C45783"] }}
      pcbX={23.5} pcbY={9} pcbRotation={270}
      connections={{ pin1: "net.VBUS", pin2: "net.GND" }} />
    {/* EPAD: ~0.8W at 2A (theta-JA 60C/W). Add 4-5 0.3mm via-in-pad thermal vias at fab review (tscircuit DRC rejects vias inside SMD pads) */}
    <resistor name="R_USB_SNUB" resistance="2" footprint="0603"
      pcbX={23} pcbY={20} pcbRotation={90}
      connections={{ pin1: "net.VBUS", pin2: "net.USB_SNUB" }} />
    <capacitor name="C_USB_SNUB" capacitance="10uF" maxVoltageRating="25V" footprint="0805"
      pcbX={26} pcbY={20} pcbRotation={270}
      connections={{ pin1: "net.USB_SNUB", pin2: "net.GND" }} />
    {/* 1uH 4.5A/5.3A-sat inductor (FTC252010S1R0MBCA, LCSC C5832356) */}
    <FTC252010S1R0MBCA
      name="L_USB"
      pcbX={15.63}
      pcbY={6.5} pcbRotation={270}
      connections={{ pin1: "net.USB_SW", pin2: "net.USB_BAT" }}
    />
    {/* Output caps (datasheet: 2x 22uF + 0.5R/22uF damping) */}
    <capacitor name="C_USB_OUT1" capacitance="22uF" maxVoltageRating="25V" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C77091"] }}
      pcbX={11.5} pcbY={6.1} pcbRotation={90}
      connections={{ pin1: "net.USB_BAT", pin2: "net.GND" }} />
    <capacitor name="C_USB_OUT2" capacitance="22uF" maxVoltageRating="25V" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C77091"] }}
      pcbX={7.5} pcbY={6.5} pcbRotation={90}
      connections={{ pin1: "net.USB_BAT", pin2: "net.GND" }} />
    <resistor name="R_USB_DAMP" resistance="0.5" footprint="0603"
      pcbX={19} pcbY={4.5} pcbRotation={0}
      connections={{ pin1: "net.USB_BAT", pin2: "net.USB_DAMP" }} />
    <capacitor name="C_USB_DAMP" capacitance="22uF" maxVoltageRating="25V" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C77091"] }}
      pcbX={19} pcbY={-0.8} pcbRotation={0}
      connections={{ pin1: "net.USB_DAMP", pin2: "net.GND" }} />
    <resistor name="R_ICHG" resistance="68k" footprint="0603"
      pcbX={12.9} pcbY={9.3} pcbRotation={180}
      connections={{ pin1: "net.USB_ICHG", pin2: "net.GND" }} />
    {/* No thermistor fitted: datasheet requires 51k to GND (NTC must not float) */}
    <resistor name="R_NTC" resistance="51k" footprint="0603"
      pcbX={12.8} pcbY={19.1} pcbRotation={0}
      connections={{ pin1: "net.USB_NTC", pin2: "net.GND" }} />
    <resistor name="R_TEST" resistance="1k" footprint="0603"
      pcbX={16.5} pcbY={19.1} pcbRotation={180}
      connections={{ pin1: "net.USB_TEST", pin2: "net.USB_BAT" }} />

    {/* ---------------- Hardware UVLO + 3V3 LDO ----------------
        SSP61CC3302MR CMOS-output detector: output low below 3.30V (falling), releases at
        ~3.47V (5% hysteresis) -> drives RT9080 EN directly. Solar recovery is automatic. */}
    <SSP61CC3302MR
      name="U_UVLO"
      pcbX={-4}
      pcbY={-1} pcbRotation={0}
      connections={{ VIN: "net.VBAT", GND: "net.GND", VOUT: "net.LDO_EN" }}
    />
    <capacitor name="C_UVLO" capacitance="100nF" footprint="0603"
      pcbX={-4} pcbY={-3.9} pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />
    {/* RT9080-33GJ5: 600mA, 2uA Iq, 0.31V dropout @600mA */}
    <RT9080_33GJ5
      name="U_LDO"
      pcbX={1}
      pcbY={-1} pcbRotation={180}
      connections={{
        VIN: "net.VBAT",
        GND: "net.GND",
        EN: "net.LDO_EN",
        VOUT: "net.VCC_3V3",
      }}
    />
    <capacitor name="C_LDO_IN" capacitance="10uF" maxVoltageRating="10V" footprint="0805"
      pcbX={1} pcbY={2.5} pcbRotation={180}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />
    <capacitor name="C_LDO_OUT" capacitance="22uF" maxVoltageRating="10V" footprint="0805" maxDecouplingTraceLength="30mm"
      pcbX={4.7} pcbY={-1} pcbRotation={90}
      connections={{ pin1: "net.VCC_3V3", pin2: "net.GND" }} />


    {/* ---------------- Hand-routed 2A power paths (1mm, top layer) ----------------
        Autorouter does not reliably honor trace width, so the USB-C charge loop and the
        battery connection are drawn explicitly. Coordinates are absolute board mm. */}
    {/* VBUS: both USB-C VBUS pins -> bar at x=19.5 -> y=9.6 -> IP2312 VIN (C_USB_IN taps the bar).
        CC1/CC2 sit inside the VBUS loop and escape through vias to the bottom layer. */}
    <PowerTrace from=".J_USBC > .VBUS1" fromFrame={[27.2, 12.5, 90]} to=".U_USB_CHG > .VIN"
      via={[[19.5, 11], [19.5, 9.6], [16.91, 9.6]]} />
    <PowerTrace from=".J_USBC > .VBUS2" fromFrame={[27.2, 12.5, 90]} to=".J_USBC > .VBUS1"
      via={[[22, 14], [22, 11]]} />
    {/* Snubber R_USB_SNUB -> down the left of R_CC1 -> VBUS2 bar (keeps clear of CC1 / GND2) */}
    <PowerTrace from=".R_USB_SNUB > .pin1" fromFrame={[23, 20, 90]} to=".J_USBC > .VBUS2"
      via={[[21.7, 19.18], [21.7, 14]]} width="0.5mm" />
    <PowerTrace from=".R_USB_SNUB > .pin2" fromFrame={[23, 20, 90]} to=".C_USB_SNUB > .pin1"
      via={[[26, 20.82]]} width="0.5mm" />
    <PowerTrace from=".C_USB_IN2 > .pin1" fromFrame={[23.5, 9, 270]} to=".U_USB_CHG > .VIN"
      via={[[23.5, 9.95], [19.5, 9.95], [19.5, 9.6], [16.91, 9.6]]} />
    <PowerTrace from=".C_USB_IN > .pin1" fromFrame={[18.8, 7.5, 270]} to=".U_USB_CHG > .VIN"
      via={[[18.8, 9.6], [16.91, 9.6]]} />
    {/* Switch node: IP2312 SW -> L_USB, straight down (shortest possible) */}
    <PowerTrace from=".U_USB_CHG > .SW" fromFrame={[15, 14, 180]} to=".L_USB > .pin1"
      via={[[15.63, 9]]} />
    {/* VBAT bus: L_USB -> C_USB_OUT1 -> C_USB_OUT2 -> vertical bus x=4 -> J_BATT B+ */}
    <PowerTrace from=".L_USB > .pin2" fromFrame={[15.63, 6.5, 270]} to=".C_USB_OUT1 > .pin1"
      via={[[15.63, 4.64]]} />
    <PowerTrace from=".C_USB_OUT2 > .pin1" fromFrame={[7.5, 6.5, 90]} to=".C_USB_OUT1 > .pin1"
      via={[[7.5, 4.64]]} />
    {/* IP2312 BAT (battery sense/supply pin) -> VBAT run at y=4.64, through the gap between C_USB_OUT1/2 */}
    <PowerTrace from=".U_USB_CHG > .BAT" fromFrame={[15, 14, 180]} to=".C_USB_OUT1 > .pin1"
      via={[[13.09, 10.6], [9.5, 10.6], [9.5, 4.64]]} width="0.5mm" />
    {/* R_TEST VBAT end -> around the left of the IP2312 (keeps VBAT off the exposed GND pad) -> BAT trace */}
    <PowerTrace from=".R_TEST > .pin2" fromFrame={[16.5, 19.1, 180]} to=".U_USB_CHG > .BAT"
      via={[[15.68, 20.6], [10.5, 20.6], [10.5, 10.6], [13.09, 10.6]]} width="0.4mm" />
    {/* Short GND links the autorouter kept colliding on (GND pours cover the rest) */}
    <PowerTrace from=".C_USB_DAMP > .pin2" fromFrame={[19, -0.8, 0]} to=".C_USB_IN > .pin2"
      via={[[20.78, 0.4], [20.78, 6.59]]} width="0.3mm" />
    <PowerTrace from=".R_CC1 > .pin2" fromFrame={[23, 16.5, 90]} to=".J_USBC > .GND2"
      via={[[24.4, 17.32], [25.45, 16.27]]} width="0.3mm" />
    {/* USB charger battery-side disconnect: removes the IP2312's ~40uA battery standby drain.
        The battery reaches the IP2312 through BAT *and* through L_USB into SW (internal body diode),
        so the whole charger output (USB_BAT) is isolated, not just the BAT pin.
          Q_USB_ISO P-FET: drain = USB_BAT (charger side), source = VBAT. Body diode conducts
          charger -> battery only, so with the FET off the battery cannot feed the charger.
          No VBUS: R_ISO_PU holds gate = source -> off.  VBUS: Q_ISO_DRV pulls the gate low via
          R_ISO_SER (100k), so turn-on takes ~0.2ms and inrush into the 66uF output caps stays
          ~0.5A (doesn't trip the DW01A short-circuit detector). */}
    <AONR21321
      name="Q_USB_ISO"
      pcbX={6.8}
      pcbY={11.6}
      pcbRotation={0}
      connections={{
        S1: "net.VBAT", S2: "net.VBAT", S3: "net.VBAT",
        G: "net.USB_ISO_G",
        D1: "net.USB_BAT", D2: "net.USB_BAT", D3: "net.USB_BAT", D4: "net.USB_BAT", D5: "net.USB_BAT",
      }}
    />
    <resistor name="R_ISO_PU" resistance="1M" footprint="0603"
      pcbX={6.6} pcbY={14.5} pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.USB_ISO_G" }} />
    <A_2N7002
      name="Q_ISO_DRV"
      pcbX={6.5}
      pcbY={17}
      pcbRotation={0}
      connections={{ G: "net.VBUS", S: "net.GND", D: "net.USB_ISO_DRV" }}
    />
    <resistor name="R_ISO_SER" resistance="100k" footprint="0603"
      pcbX={6.6} pcbY={19.5} pcbRotation={0}
      connections={{ pin1: "net.USB_ISO_G", pin2: "net.USB_ISO_DRV" }} />
    <resistor name="R_ISO_GPD" resistance="100k" footprint="0603"
      pcbX={9} pcbY={17} pcbRotation={90}
      connections={{ pin1: "net.VBUS", pin2: "net.GND" }} />
    {/* VBUS to the disconnect gate driver: snubber VBUS node -> y=21.4 (above the R_TEST/BAT run,
        below the protection parts) -> R_ISO_GPD -> Q_ISO_DRV gate. Hand-routed: the autorouter's
        long VBUS detours kept colliding in the charger area. */}
    <PowerTrace from=".R_USB_SNUB > .pin1" fromFrame={[23, 20, 90]} to=".R_ISO_GPD > .pin1"
      via={[[19.2, 19.18], [19.2, 23.9], [9.9, 23.9], [9.9, 16.18]]} width="0.3mm" />
    <PowerTrace from=".Q_ISO_DRV > .G" fromFrame={[6.5, 17, 0]} to=".R_ISO_GPD > .pin1"
      via={[[8.25, 16.1]]} width="0.3mm" />
    {/* CC2 -> right of the GND1 pad and the shell hole -> R_CC2 */}
    <PowerTrace from=".J_USBC > .CC2" fromFrame={[27.2, 12.5, 90]} to=".R_CC2 > .pin1"
      via={[[27.1, 13], [27.1, 6.4], [25.5, 4.17]]} width="0.25mm" />
    {/* 2A path: charger output caps -> x=9.5 -> Q_USB_ISO drain pad; sources -> VBAT trace (x=4) */}
    <PowerTrace from=".C_USB_OUT1 > .pin1" fromFrame={[11.5, 6.1, 90]} to=".Q_USB_ISO > .D5"
      via={[[9.5, 4.64], [9.5, 11.95]]} />
    <PowerTrace from=".Q_USB_ISO > .S1" fromFrame={[6.8, 11.6, 0]} to=".J_BATT > .B_POS"
      via={[[5.825, 9.4], [4, 9.4], [4, 25.8], [3.46, 25.8]]} />
    <PowerTrace from=".Q_USB_ISO > .S2" fromFrame={[6.8, 11.6, 0]} to=".Q_USB_ISO > .S1"
      via={[[6.475, 9.4], [5.825, 9.4]]} width="0.4mm" />
    <PowerTrace from=".Q_USB_ISO > .S3" fromFrame={[6.8, 11.6, 0]} to=".Q_USB_ISO > .S1"
      via={[[7.125, 9.4], [5.825, 9.4]]} width="0.4mm" />
    {/* 3V3 rail: LDO VOUT -> C_LDO_OUT, and a clean 0.5mm top-layer run to the XIAO 3V3 pin */}
    <PowerTrace from=".C_LDO_OUT > .pin1" fromFrame={[4.7, -1, 90]} to=".U_LDO > .VOUT"
      via={[[4.7, -2.15]]} width="0.5mm" />
    <PowerTrace from=".U_LDO > .VOUT" fromFrame={[1, -1, 180]} to=".J_XIAO_R > .V3V3"
      via={[[1.95, -6], [-3.5, -11.5], [-3.5, -20.54]]} width="0.5mm" />
    {/* 3V3 to J_GPIO: straight left at y=-9.15 between the XIAO D8/D7 pins, joining the LDO -> XIAO run */}
    <PowerTrace from=".J_GPIO > .V3V3" fromFrame={[-28, -18.27, 90]} to=".U_LDO > .VOUT"
      via={[[-26.8, -11.65], [-3.5, -11.65], [-3.5, -11.5], [1.95, -6]]} width="0.4mm" />
    {/* JST PH 2.0 battery plug, in parallel with J_BATT (before the DW01A protection).
        Polarity: pin1 (right) = +, pin2 (left) = -. JST battery-lead polarity is NOT standardized: check every pack.
        Use either J_BATT or J_BATT_JST, never both at once. */}
    <S2B_PH_K_S
      name="J_BATT_JST"
      pcbX={-7.75}
      pcbY={25.8}
      pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.BATT_NEG" }}
    />
    <silkscreentext text="+" pcbX={-6.775} pcbY={24} fontSize="1.4mm" />
    <silkscreentext text="-" pcbX={-8.775} pcbY={24} fontSize="1.4mm" />
    <silkscreentext text="JST" pcbX={-11.6} pcbY={24.8} fontSize="0.8mm" />
    {/* JST + -> east along y=23.3 -> J_BATT B+ */}
    <PowerTrace from=".J_BATT_JST > .pin1" fromFrame={[-7.75, 25.8, 0]} to=".J_BATT > .B_POS"
      via={[[3.46, 25.8]]} />
    {/* JST - -> north, over the B+ pad at y=27.6 (under the terminal bodies) -> J_BATT B- */}
    <PowerTrace from=".J_BATT_JST > .pin2" fromFrame={[-7.75, 25.8, 0]} to=".J_BATT > .B_NEG"
      via={[[-8.775, 30.1], [8.54, 30.1]]} />
    {/* DW01A supply: VBAT bus (x=4) -> y=22.1 (between the VBUS run and the protection parts) -> R_PROT_VCC */}
    <PowerTrace from=".R_PROT_VCC > .pin1" fromFrame={[26, 29, 90]} to=".J_BATT > .B_POS"
      via={[[24.8, 28.18], [24.8, 24.6], [4, 24.6], [4, 25.8], [3.46, 25.8]]} width="0.3mm" />
    {/* R_PROT_VM GND end -> Q_PROT S2 (P-/GND) directly, keeps the OC gate route clear */}
    <PowerTrace from=".R_PROT_VM > .pin2" fromFrame={[15.5, 25.9, 0]} to=".Q_PROT > .S2"
      via={[[15.3, 27]]} width="0.3mm" />
    {/* Battery negative -> protection FET S1 (charge/discharge current flows here).
    */}
    <PowerTrace from=".J_BATT > .B_NEG" fromFrame={[6, 27.6, 0]} to=".Q_PROT > .S1"
      via={[[11.8, 27.6], [11.8, 29.95]]} />
  </group>
)
