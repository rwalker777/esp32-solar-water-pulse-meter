import { ScrewTerminal2P } from "./parts/ScrewTerminal2P"
import { CN3791 } from "./parts/CN3791"
import { AO3401A } from "./parts/AO3401A"
import { SS34 } from "./parts/SS34"
import { FXL0630_150_M } from "./parts/FXL0630_150_M"
import { PowerTrace } from "./parts/PowerTrace"
import { A_1N4148WS } from "./parts/A_1N4148WS"
import { SMAJ24A } from "./parts/SMAJ24A"
import { RVT47UF35V67RV0039 } from "./parts/RVT47UF35V67RV0039"

/**
 * 12V solar panel -> CN3791 MPPT buck charger -> VBAT (1S Li-ion, 4.2V float).
 *
 * Topology follows the CN3791 datasheet (Consonance Rev 1.0, Fig. 1):
 *   VSOLAR -> Q_SW (P-FET, source) -> drain -> D_SOLAR_BLOCK -> SW node
 *   SW node -> L_BUCK -> CSP -> R_CS -> BAT (= VBAT)
 *   D_BUCK free-wheels SW node to GND.
 * D_SOLAR_BLOCK sits in the datasheet "D1" position (P-FET drain -> SW node). This
 * blocks the battery -> inductor -> P-FET body diode -> VCC path at night, so the
 * whole panel side (CN3791 VCC, MPPT divider, ADC divider) is unpowered in darkness
 * (battery drain ~9uA into BAT/CSP only). It also protects against a reversed panel.
 * A blocking diode on the *output* would put a ~0.4V drop between the BAT sense pin
 * and the cell and stop charging at ~3.8V, so it must not go there.
 *
 * Charge current: I = 120mV / R_CS = 120mV / 68mOhm = ~1.76A
 * MPPT setpoint:  Vmp = 1.205V * (1 + R_MPPT1 / R_MPPT2) = 1.205 * (1 + 100k/7.5k) = ~17.3V
 */
export const MpptCharger = () => (
  <group name="MpptCharger" schX={0} schY={10.8} pcbX={0} pcbY={0}>
    {/* Solar panel input: board-edge 5.08mm screw terminal, wire entry facing y+ */}
    <ScrewTerminal2P
      name="J_SOLAR" schX={-12} schY={0}
      pin1Label="SOLAR_POS"
      pin2Label="GND"
      silkMarks={["+", "-"]}
      silkTitle="SOLAR"
      pcbX={-19.8}
      pcbY={19.6}
      connections={{ SOLAR_POS: "net.SOLAR_IN", GND: "net.GND" }}
    />
    {/* Reverse-polarity protection: series Schottky between the terminal + and VSOLAR.
        A reversed panel is blocked here instead of putting -Voc on the CN3791 VCC (abs min -0.3V).
        Loss ~0.4V x ~0.5A input current = ~0.2W (~2.4%) at full charge.
        Horizontal under the top-left mounting hole, cathode (left) drops straight onto the VSOLAR rail. */}
    <SS34
      name="D_SOLAR_REV" schX={-13.4} schY={1.3} schOrientation="neg_top"
      pcbX={-28.7}
      pcbY={15.6} pcbRotation={0}
      connections={{ anode: "net.SOLAR_IN", cathode: "net.VSOLAR" }}
    />
    {/* Hot-plug protection on VSOLAR (after D_SOLAR_REV, so a reversed panel never drives them):
        a panel connected live through long leads rings against the ceramic input caps and can
        reach ~2x Voc (~40V) vs the CN3791 30V abs max. The electrolytic's ESR damps the LC
        (datasheet recommends electrolytic + ceramic); SMAJ24A (Vbr >= 26.7V, above a cold
        12V-panel Voc of ~24.8V at -20C) clamps what is left. */}
    <SMAJ24A
      name="D_SOLAR_TVS" schX={-12.6} schY={-2.5}
      pcbX={-29.8}
      pcbY={4} pcbRotation={270}
      connections={{ C: "net.VSOLAR", A: "net.GND" }}
    />
    <RVT47UF35V67RV0039
      name="C_SOL_BULK" schX={-6} schY={-2.5} schOrientation="vertical"
      maxVoltageRating="35V"
      pcbX={-22.5}
      pcbY={0.5} pcbRotation={0}
      connections={{ pin1: "net.VSOLAR", pin2: "net.GND" }}
    />

    {/* Input capacitors: 2x 10uF/50V X7R (>= 2x 21V Voc) + 100nF HF bypass */}
    <capacitor name="C_SOL1" schX={-10.8} schY={-2.5} schOrientation="vertical" capacitance="10uF" maxVoltageRating="50V" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C531431"] }}
      pcbX={-30.5} pcbY={10.3} pcbRotation={270}
      connections={{ pin1: "net.VSOLAR", pin2: "net.GND" }} />
    <capacitor name="C_SOL2" schX={-9.2} schY={-2.5} schOrientation="vertical" capacitance="10uF" maxVoltageRating="50V" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C531431"] }}
      pcbX={-27.6} pcbY={10.3} pcbRotation={270}
      connections={{ pin1: "net.VSOLAR", pin2: "net.GND" }} />
    <capacitor name="C_SOL3" schX={-7.6} schY={-2.5} schOrientation="vertical" capacitance="100nF" maxVoltageRating="50V" footprint="0603"
      pcbX={-25} pcbY={10.3} pcbRotation={270}
      connections={{ pin1: "net.VSOLAR", pin2: "net.GND" }} />

    {/* MPPT divider: Vmp = 1.205 * (1 + 100k/7.5k) = 17.27V (both JLC basic parts). Horizontal row under the CN3791, both rot 180:
        R_MPPT1 (right) taps the 0.3mm VSOLAR feed at y=-4.15; the MPPT pin drops onto the FB node;
        R_MPPT2's GND end (left) is tied to C_COM's GND pad. */}
    <resistor name="R_MPPT1" schX={5} schY={-1.6} schOrientation="vertical" resistance="100k" footprint="0603"
      supplierPartNumbers={{ jlcpcb: ["C25803"] }}
      pcbX={-4.6} pcbY={-2.4} pcbRotation={180}
      connections={{ pin1: "net.VSOLAR", pin2: "net.MPPT_FB" }} />
    <resistor name="R_MPPT2" schX={5} schY={-3} schOrientation="vertical" resistance="7.5k" footprint="0603"
      supplierPartNumbers={{ jlcpcb: ["C23234"] }}
      pcbX={-7.8} pcbY={-2.4} pcbRotation={180}
      connections={{ pin1: "net.MPPT_FB", pin2: "net.GND" }} />

    {/* CN3791 MPPT Li-ion charger (SSOP-10, LCSC C154992). Rotated 270 and placed beside R_CS so the
        CSP/BAT Kelvin pair is ~4.5mm (datasheet layout rule). Right column top->bottom:
        DRV, VCC, CSP, BAT, MPPT; left column: VG, GND, CHRG, DONE, COM. */}
    <CN3791
      name="U_MPPT" schX={0} schY={0}
      pcbX={-6.5}
      pcbY={1.5} pcbRotation={270}
      connections={{
        VCC: "net.VSOLAR",
        GND: "net.GND",
        VG: "net.MPPT_VG",
        DRV: "net.MPPT_DRV",
        COM: "net.MPPT_COM",
        MPPT: "net.MPPT_FB",
        CSP: "net.MPPT_CSP",
        BAT: "net.VBAT",
        // Status outputs unused: datasheet says tie unused CHRG/DONE to GND
        N_CHRG: "net.GND",
        N_DONE: "net.GND",
      }}
    />
    {/* 100nF between VG and VCC (gate-drive supply), required by datasheet */}
    <capacitor name="C_VG" schX={-2.4} schY={1.2} schOrientation="horizontal" capacitance="100nF" maxVoltageRating="50V" footprint="0603"
      pcbX={-11.4} pcbY={3.8} pcbRotation={270}
      connections={{ pin1: "net.VSOLAR", pin2: "net.MPPT_VG" }} />
    {/* Loop compensation: COM -> 120R -> 220nF -> GND */}
    <resistor name="R_COM" schX={-2.4} schY={-1.4} schOrientation="vertical" resistance="120" footprint="0603"
      pcbX={-12.1} pcbY={-0.5} pcbRotation={180}
      connections={{ pin1: "net.MPPT_COM", pin2: "net.MPPT_COM_RC" }} />
    <capacitor name="C_COM" schX={-2.4} schY={-2.8} schOrientation="vertical" capacitance="220nF" footprint="0603"
      pcbX={-15.2} pcbY={-0.5} pcbRotation={180}
      connections={{ pin1: "net.MPPT_COM_RC", pin2: "net.GND" }} />
    {/* COM -> R_COM -> C_COM in a straight line at y=-0.5; C_COM GND to pour */}
    <PowerTrace from=".U_MPPT > .COM" fromFrame={[-6.5, 1.5, 270]} to=".R_COM > .pin1"
      via={[]} width="0.3mm" />
    <PowerTrace from=".R_COM > .pin2" fromFrame={[-12.1, -0.5, 180]} to=".C_COM > .pin1"
      via={[]} width="0.3mm" />
    {/* VG -> C_VG (left of the IC) */}
    <PowerTrace from=".U_MPPT > .VG" fromFrame={[-6.5, 1.5, 270]} to=".C_VG > .pin2"
      via={[[-11.4, 3.5]]} width="0.3mm" />
    {/* VCC (gate-drive supply) -> C_VG.pin1 -> y=5.2 run -> VSOLAR rail beside Q_SW source, so the
        gate-drive return loop stays local instead of using the uA ADC/divider feed */}
    <PowerTrace from=".U_MPPT > .VCC" fromFrame={[-6.5, 1.5, 270]} to=".C_VG > .pin1"
      via={[[-2.3, 2.5], [-2.3, 5.2], [-11.4, 5.2]]} width="0.4mm" />
    <PowerTrace from=".C_VG > .pin1" fromFrame={[-11.4, 3.8, 270]} to=".Q_SW > .S"
      via={[[-11.4, 5.2], [-23.5, 5.2], [-23.5, 13.3], [-21.95, 13.3]]} width="0.4mm" />
    {/* GND, CHRG, DONE tied together on the left pad ends (datasheet: unused status pins to GND) */}
    <PowerTrace from=".U_MPPT > .GND" fromFrame={[-6.5, 1.5, 270]} to=".U_MPPT > .N_DONE"
      via={[[-9.9, 2.5], [-9.9, 0.5]]} width="0.3mm" />
    {/* Kelvin sense pair: CSP enters the gap under R_CS to the inner edge of pin1; BAT lands on pin2 */}
    <PowerTrace from=".U_MPPT > .CSP" fromFrame={[-6.5, 1.5, 270]} to=".R_CS > .pin1"
      via={[[0.33, 1.5]]} width="0.25mm" />
    <PowerTrace from=".U_MPPT > .BAT" fromFrame={[-6.5, 1.5, 270]} to=".R_CS > .pin2"
      via={[[0.0, 0.5]]} width="0.25mm" />
    {/* MPPT pin -> divider tap; divider top -> VSOLAR feed at y=-4.15 */}
    <PowerTrace from=".U_MPPT > .MPPT" fromFrame={[-6.5, 1.5, 270]} to=".R_MPPT1 > .pin2"
      via={[[-3.74, -1.4], [-5.42, -1.4]]} width="0.25mm" />
    <PowerTrace from=".R_MPPT1 > .pin2" fromFrame={[-4.6, -2.4, 180]} to=".R_MPPT2 > .pin1"
      via={[]} width="0.25mm" />
    <PowerTrace from=".R_MPPT1 > .pin1" fromFrame={[-4.6, -2.4, 180]} to=".R_SOLAR_TOP > .pin1"
      via={[[-3.78, -4.15], [-16.83, -4.15]]} width="0.3mm" />
    <PowerTrace from=".R_MPPT2 > .pin2" fromFrame={[-7.8, -2.4, 180]} to=".C_COM > .pin2"
      via={[[-8.63, -3.4], [-16.02, -3.4]]} width="0.3mm" />
    {/* Battery-temperature inhibit: the guard (BatteryTemp.tsx) pulls CHG_INH low when the pack is
        too cold or too hot; D_INH_MPPT then clamps the MPPT pin to ~0.5V (< 1.205V), so the CN3791
        sees a collapsed panel and cuts the charge current. FB tap: y=-1.4 above R_MPPT2. */}
    <A_1N4148WS name="D_INH_MPPT" schX={6.6} schY={-2.3} schOrientation="pos_left" pcbX={-11.4} pcbY={-2.55} pcbRotation={0}
      connections={{ anode: "net.MPPT_FB", cathode: "net.CHG_INH" }} />
    <PowerTrace from=".R_MPPT1 > .pin2" fromFrame={[-4.6, -2.4, 180]} to=".D_INH_MPPT > .anode"
      via={[[-5.42, -1.4], [-10.23, -1.4]]} width="0.2mm" />
    {/* C_INH: holds CHG_INH low-impedance at the switching frequency when the guard releases it
        (or is unpowered), so switch-node pickup on the long CHG_INH run can't couple into MPPT_FB
        through the diode capacitance */}
    <capacitor name="C_INH" schX={8.2} schY={-2.8} schOrientation="pos_bottom" capacitance="100nF" footprint="0603"
      pcbX={-15} pcbY={-2.5} pcbRotation={0}
      connections={{ pin1: "net.GND", pin2: "net.CHG_INH" }} />
    <PowerTrace from=".C_INH > .pin2" fromFrame={[-15, -2.5, 0]} to=".D_INH_MPPT > .cathode"
      via={[]} width="0.2mm" />

    {/* High-side P-FET switch: AO3401A (-30V, VGS clamp by CN3791 is ~6.3V typ / 8V max) */}
    <AO3401A
      name="Q_SW" schX={3.4} schY={0.4}
      pcbX={-21}
      pcbY={10.3} pcbRotation={90}
      connections={{ G: "net.MPPT_DRV", S: "net.VSOLAR", D: "net.MPPT_QD" }}
    />
    {/* Datasheet D1 position: blocks night-time back-feed into the panel side */}
    <SS34
      name="D_SOLAR_BLOCK" schX={3.47} schY={1.6} schOrientation="pos_bottom"
      pcbX={-11.5}
      pcbY={11} pcbRotation={180}
      connections={{ anode: "net.MPPT_QD", cathode: "net.MPPT_SW" }}
    />
    {/* Free-wheel Schottky (datasheet D2) */}
    <SS34
      name="D_BUCK" schX={5} schY={1.6} schOrientation="pos_bottom"
      pcbX={-11}
      pcbY={6.9}
      pcbRotation={180}
      connections={{ cathode: "net.MPPT_SW", anode: "net.GND" }}
    />
    {/* 15uH 3A/4A-sat molded inductor (FXL0630-150-M, LCSC C177243) */}
    <FXL0630_150_M
      name="L_BUCK" schX={6.6} schY={2.8} schOrientation="horizontal"
      pcbX={-2.8}
      pcbY={8} pcbRotation={180}
      connections={{ pin1: "net.MPPT_SW", pin2: "net.MPPT_CSP" }}
    />
    {/* Current sense 68mOhm 1W 1206 -> 1.76A; keep CSP/BAT Kelvin traces short */}
    <resistor name="R_CS" schX={8.6} schY={2.8} schOrientation="horizontal" resistance="68mohm" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C22450694"] }}
      pcbX={0.33} pcbY={1.5} pcbRotation={270}
      connections={{ pin1: "net.MPPT_CSP", pin2: "net.VBAT" }} />
    {/* Output capacitance at BAT: 22uF/25V X5R 1206, Samsung CL31A226KAHNNNE (C12891, JLC basic) */}
    <capacitor name="C_MPPT_OUT" schX={10.2} schY={1.8} schOrientation="vertical" capacitance="22uF" maxVoltageRating="25V" footprint="1206"
      supplierPartNumbers={{ jlcpcb: ["C12891"] }}
      pcbX={1.6} pcbY={-2.7} pcbRotation={0}
      connections={{ pin1: "net.VBAT", pin2: "net.GND" }} />


    {/* ---- Hand-routed 1mm power loop (autorouter ignores nominalTraceWidth) ---- */}
    {/* J_SOLAR+ -> straight down -> left along y=15.6 -> D_SOLAR_REV anode */}
    <PowerTrace from=".J_SOLAR > .SOLAR_POS" fromFrame={[-19.8, 19.6, 0]} to=".D_SOLAR_REV > .anode"
      via={[[-22.34, 15.6]]} />
    {/* VSOLAR rail at y=13.3: D_SOLAR_REV cathode -> input caps -> Q_SW source */}
    <PowerTrace from=".D_SOLAR_REV > .cathode" fromFrame={[-28.7, 15.6, 0]} to=".Q_SW > .S"
      via={[[-30.9, 13.3], [-21.95, 13.3]]} />
    <PowerTrace from=".C_SOL1 > .pin1" fromFrame={[-30.5, 10.3, 270]} to=".Q_SW > .S"
      via={[[-30.5, 13.3], [-21.95, 13.3]]} />
    <PowerTrace from=".C_SOL2 > .pin1" fromFrame={[-27.6, 10.3, 270]} to=".Q_SW > .S"
      via={[[-27.6, 13.3], [-21.95, 13.3]]} />
    <PowerTrace from=".C_SOL3 > .pin1" fromFrame={[-25, 10.3, 270]} to=".Q_SW > .S"
      via={[[-25, 13.3], [-21.95, 13.3]]} width="0.6mm" />
    {/* Bulk electrolytic (in the space between the TVS and Q_SW): + -> up x=-25.17 -> y=5.2 ->
        x=-23.5 (shared with the VCC run) -> VSOLAR rail at Q_SW source. TVS cathode -> bulk +. */}
    <PowerTrace from=".C_SOL_BULK > .pin1" fromFrame={[-22.5, 0.5, 0]} to=".Q_SW > .S"
      via={[[-25.17, 5.2], [-23.5, 5.2], [-23.5, 13.3], [-21.95, 13.3]]} width="1mm" />
    <PowerTrace from=".D_SOLAR_TVS > .C" fromFrame={[-29.8, 4, 270]} to=".C_SOL_BULK > .pin1"
      via={[[-27.0, 6.4], [-27.0, 0.5]]} width="0.6mm" />
    {/* TVS anode -> left board edge -> C_SOL1 GND (keeps the autorouter's GND hop off the VSOLAR feed) */}
    <PowerTrace from=".D_SOLAR_TVS > .A" fromFrame={[-29.8, 4, 270]} to=".C_SOL1 > .pin2"
      via={[[-31.8, 1.6], [-31.8, 8.84]]} width="0.5mm" />
    {/* VSOLAR feed to the MPPT and solar ADC dividers (uA only): bulk-cap + -> down to y=-4.15
        (below the MPPT cluster) -> R_SOLAR_TOP (tap at x=-16.83) -> R_MPPT1 (x=-3.78). Keeps the
        autorouter from dragging VSOLAR diagonally across the board. */}
    <PowerTrace from=".R_SOLAR_TOP > .pin1" fromFrame={[-16, -6, 0]} to=".C_SOL_BULK > .pin1"
      via={[[-16.83, -4.15], [-25.17, -4.15]]} width="0.3mm" />
    {/* Q_SW drain -> blocking diode anode */}
    <PowerTrace from=".Q_SW > .D" fromFrame={[-21, 10.3, 90]} to=".D_SOLAR_BLOCK > .anode"
      via={[[-18.1, 9.15], [-18.1, 11]]} />
    {/* Switch node: blocking diode cathode + freewheel diode cathode -> L_BUCK */}
    <PowerTrace from=".D_SOLAR_BLOCK > .cathode" fromFrame={[-11.5, 11, 180]} to=".L_BUCK > .pin1"
      via={[[-7.6, 11], [-7.6, 8]]} />
    <PowerTrace from=".D_BUCK > .cathode" fromFrame={[-11, 6.9, 180]} to=".L_BUCK > .pin1"
      via={[[-7.6, 6.9], [-7.6, 8]]} />
    {/* L_BUCK -> current-sense resistor (CSP) */}
    <PowerTrace from=".L_BUCK > .pin2" fromFrame={[-2.8, 8, 180]} to=".R_CS > .pin1"
      via={[[0.33, 4]]} />
    {/* Solar charger output -> y=-1.0 -> shared VBAT bus (x=4) -> J_BATT B+ */}
    <PowerTrace from=".R_CS > .pin2" fromFrame={[0.33, 1.5, 270]} to=".J_BATT > .B_POS"
      via={[[0.33, -1], [4, -1], [4, 17.8], [3.46, 17.8]]} />
    <PowerTrace from=".C_MPPT_OUT > .pin1" fromFrame={[1.6, -2.7, 0]} to=".R_CS > .pin2"
      via={[[0.14, -1]]} />
  </group>
)
