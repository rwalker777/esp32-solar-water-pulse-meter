import { MCP6547T_E_MS } from "./parts/MCP6547T_E_MS"
import { PowerTrace } from "./parts/PowerTrace"

/**
 * Battery-temperature charge guard (always on).
 *
 * A 100k B3950 NTC and a dual nano-power comparator stop BOTH chargers when the pack is below
 * ~+1C or above ~43C. Li-ion must not be charged below 0C (lithium plating) and most 18650s are
 * rated <=45C for charging. The ESP32 can't do this: it is asleep.
 *
 * Sensor selection on J_NTC (1x3): pin1 = on-board NTC (RT_BRD), pin2 = NTC_SENSE, pin3 = GND.
 *   Default: jumper cap on 1-2 = on-board NTC. RT_BRD sits mid-board over the pack; its pad is
 *   stitched to a solder-masked bottom copper island that touches the pack through a thermal gap pad.
 *   Off-board probe: remove the cap and plug the probe onto 2-3. The probe and the cap both need
 *   pin 2, so they can't both be fitted (two NTCs in parallel would read ~14C warm at 0C).
 *   The island is on the NTC_ONB net, not GND, so the GND pour (which carries charger heat) stays
 *   clear of it.
 *
 *   NTC_VDD = VBAT via R_NTCF 10k / C_NTCF 1uF filter
 *   NTC_SENSE = NTC_VDD -R_NTC_TOP 1M- [NTC to GND], 100nF
 *   thresholds (same supply, so the whole thing is ratiometric to VBAT):
 *     NTC_VDD -2M- TH_COLD -510k- TH_HOT -120k- GND   (100nF on each tap)
 *     cold: NTC_SENSE > TH_COLD (0.240 x VDD)  -> +1.2C    hot: NTC_SENSE < TH_HOT (0.0456 x VDD) -> 42.6C
 *   U_TEMP A (hot):  + NTC_SENSE, - TH_HOT  ; B (cold): + TH_COLD, - NTC_SENSE.
 *   Open-drain outputs wired-OR onto CHG_INH (low = inhibit). CHG_INH pulls the CN3791 MPPT pin (D_INH_MPPT, MpptCharger.tsx)
 *   and the TP4056 CE pin (D_INH_CE, BatteryPower.tsx) low through steering diodes.
 *
 * Fail-safe: no cap and no probe (open NTC) reads as "very cold" and blocks charging from both sources.
 * Draw: NTC divider ~3.4uA + string ~1.4uA + comparator ~1.2uA = ~6uA, always.
 * No firmware read-out: D0/D1/D2 are the XIAO's only ADC + LP-GPIO pins and are taken by the solar
 * ADC and the pulse input. For pack-temperature telemetry use a DS18B20 on a J_GPIO pin instead.
 */
export const BatteryTemp = () => (
  <group name="BatteryTemp" schX={0} schY={-6} pcbX={0} pcbY={0}>
    {/* Comparator upright (rot 0) between J_NTC and the XIAO socket. Top pad row (left->right) VDD,
        OUTB, VINB-, VINB+; bottom row OUTA, VINA-, VINA+, VSS. The two outputs and the two NTC
        inputs each link straight across under the package. */}
    <MCP6547T_E_MS
      name="U_TEMP" schX={0} schY={0}
      pcbX={-14.1}
      pcbY={-29.0}
      pcbRotation={0}
      connections={{
        VDD: "net.NTC_VDD",
        VSS: "net.GND",
        VINA_POS: "net.NTC_SENSE",
        VINA_NEG: "net.TH_HOT",
        OUTA: "net.CHG_INH",
        VINB_POS: "net.TH_COLD",
        VINB_NEG: "net.NTC_SENSE",
        OUTB: "net.CHG_INH",
      }}
    />
    <PowerTrace from=".U_TEMP > .OUTB" fromFrame={[-14.1, -29.0, 0]} to=".U_TEMP > .OUTA"
      via={[[-14.425, -28.2], [-15.075, -28.85]]} width="0.2mm" />
    <PowerTrace from=".U_TEMP > .VINB_NEG" fromFrame={[-14.1, -29.0, 0]} to=".U_TEMP > .VINA_POS"
      via={[]} width="0.2mm" />
    {/* CHG_INH to the two steering diodes is autorouted (C_INH at D_INH_MPPT keeps it quiet) */}

    {/* Row A: supply filter and NTC pull-up (refdes hidden: the J_NTC pin labels sit below) */}
    <capacitor name="C_NTCF" schX={4} schY={0.9} schOrientation="vertical" capacitance="1uF" footprint="0603"
      pcbX={-23.9} pcbY={-27.4} pcbRotation={0} pcbSx={{ "& silkscreentext": { visibility: "hidden" } }}
      connections={{ pin1: "net.NTC_VDD", pin2: "net.GND" }} />
    <resistor name="R_NTCF" schX={2.8} schY={1.6} schOrientation="horizontal" resistance="10k" footprint="0603"
      pcbX={-20.65} pcbY={-27.4} pcbRotation={0} pcbSx={{ "& silkscreentext": { visibility: "hidden" } }}
      connections={{ pin1: "net.VBAT", pin2: "net.NTC_VDD" }} />
    <resistor name="R_NTC_TOP" schX={-2.6} schY={1.4} schOrientation="vertical" resistance="1M" footprint="0603"
      pcbX={-17.4} pcbY={-27.4} pcbRotation={0} pcbSx={{ "& silkscreentext": { visibility: "hidden" } }}
      connections={{ pin1: "net.NTC_VDD", pin2: "net.NTC_SENSE" }} />
    {/* Row B */}
    <resistor name="R_THC" schX={5.4} schY={1} schOrientation="vertical" resistance="2M" footprint="0603"
      pcbX={-23.9} pcbY={-25.4} pcbRotation={0}
      connections={{ pin1: "net.NTC_VDD", pin2: "net.TH_COLD" }} />
    <capacitor name="C_THC" schX={6.9} schY={-0.2} schOrientation="vertical" capacitance="100nF" footprint="0603"
      pcbX={-20.65} pcbY={-25.4} pcbRotation={0}
      connections={{ pin1: "net.TH_COLD", pin2: "net.GND" }} />
    <capacitor name="C_NTC" schX={-3.8} schY={-0.8} schOrientation="vertical" capacitance="100nF" footprint="0603"
      pcbX={-17.4} pcbY={-25.4} pcbRotation={0}
      connections={{ pin1: "net.NTC_SENSE", pin2: "net.GND" }} />
    {/* Row C */}
    <resistor name="R_THM" schX={5.4} schY={-0.6} schOrientation="vertical" resistance="510k" footprint="0603"
      pcbX={-23.9} pcbY={-23.4} pcbRotation={0}
      connections={{ pin1: "net.TH_COLD", pin2: "net.TH_HOT" }} />
    <capacitor name="C_THH" schX={6.9} schY={-1.8} schOrientation="vertical" capacitance="100nF" footprint="0603"
      pcbX={-20.65} pcbY={-23.4} pcbRotation={0}
      connections={{ pin1: "net.TH_HOT", pin2: "net.GND" }} />
    <resistor name="R_THH" schX={5.4} schY={-2.2} schOrientation="vertical" resistance="120k" footprint="0603"
      pcbX={-17.4} pcbY={-23.4} pcbRotation={0}
      connections={{ pin1: "net.TH_HOT", pin2: "net.GND" }} />

    {/* On-board NTC (100k 1% B3950, 0603, SDNT1608X104F3950FTF), mid-board over the pack, ~20mm from
        the chargers. RT_BRD is a plain 0603 footprint (so the pick-and-place centroid is the part itself).
        Its thermal path to the pack is a separate copper-only footprint, HS_NTC (not placed, not in the BOM):
        a solder-masked top tab joined to RT_BRD pin 1 by a short 0.8mm trace, four tented 0.3mm vias, and a
        5x5mm solder-masked bottom island (all NTC_ONB). A 10x10mm thermal gap pad between the island and the
        pack couples it. HS_NTC is isSmt={false} because tscircuit pastes every plated hole of a part with SMD
        pads on both layers (ignoring coveredWithSolderMask), which would leave solder balls on the mask. */}
    <chip
      name="RT_BRD" schX={-0.2} schY={-3}
      supplierPartNumbers={{ jlcpcb: ["C919169"] }}
      manufacturerPartNumber="SDNT1608X104F3950FTF"
      pcbX={-19.0}
      pcbY={-14.5}
      pcbRotation={0}
      pinLabels={{ pin1: "NTC_ONB", pin2: "GND" }}
      connections={{ pin1: "net.NTC_ONB", pin2: "net.GND" }}
      footprint={
        <footprint>
          <smtpad portHints={["pin1"]} shape="rect" pcbX={-0.825} pcbY={0} width={0.8} height={0.95} />
          <smtpad portHints={["pin2"]} shape="rect" pcbX={0.825} pcbY={0} width={0.8} height={0.95} />
          <courtyardrect pcbX={0} pcbY={0} width={2.9} height={1.5} />
        </footprint>
      }
    />
    <chip
      name="HS_NTC" schX={-0.2} schY={-4}
      isSmt={false}
      doNotPlace
      bomDisabled
      pcbX={-21.0}
      pcbY={-14.5}
      pcbRotation={0}
      pinLabels={{ pin1: "NTC_ONB" }}
      connections={{ pin1: "net.NTC_ONB" }}
      footprint={
        <footprint>
          {/* top tab x -22.4..-20.45 (0.225mm gap to the RT_BRD pin-1 pad, bridged by the trace below) */}
          <smtpad portHints={["pin1"]} shape="rect" pcbX={-0.425} pcbY={0} width={1.95} height={1.6}
            coveredWithSolderMask noSolderPaste />
          {[[0.1, 0.4], [0.1, -0.4], [-0.8, 0.4], [-0.8, -0.4]].map(([x, y]) => (
            <platedhole key={`v${x}_${y}`} portHints={["pin1"]} shape="circle" holeDiameter={0.3} outerDiameter={0.6}
              pcbX={x} pcbY={y} coveredWithSolderMask />
          ))}
          <smtpad portHints={["pin1"]} shape="rect" layer="bottom" pcbX={1.0} pcbY={0} width={5} height={5}
            coveredWithSolderMask noSolderPaste />
        </footprint>
      }
    />
    <PowerTrace from=".RT_BRD > .pin1" fromFrame={[-19.0, -14.5, 0]} to=".HS_NTC > .pin1"
      via={[]} width="0.8mm" />
    <silkscreentext text="PACK TEMP" pcbX={-19.6} pcbY={-16.1} fontSize="0.7mm" />

    {/* Sensor select / off-board probe: 1x3 2.54mm header on the bottom edge (same part as J_ADC_SEL).
        pin1 = on-board NTC, pin2 = NTC_SENSE, pin3 = GND. Cap on 1-2 (default, silk bar) = on-board;
        probe on 2-3 = off-board. */}
    <pinheader
      name="J_NTC" schX={-2.6} schY={-2} schFacingDirection="right"
      pinCount={3}
      pitch="2.54mm"
      supplierPartNumbers={{ jlcpcb: ["C7430359"] }}
      gender="male"
      pcbX={-21.0}
      pcbY={-30.7}
      pcbRotation={0}
      pinLabels={{ pin1: "BRD", pin2: "NTC", pin3: "GND" }}
      pcbSx={{ "& silkscreentext": { visibility: "hidden" } }}
      connections={{ pin1: "net.NTC_ONB", pin2: "net.NTC_SENSE", pin3: "net.GND" }}
    />
    <silkscreentext text="BRD" pcbX={-23.54} pcbY={-28.75} fontSize="0.7mm" />
    <silkscreentext text="NTC" pcbX={-21.0} pcbY={-28.75} fontSize="0.7mm" />
    <silkscreentext text="GND" pcbX={-18.46} pcbY={-28.75} fontSize="0.7mm" />
    {/* default-cap bar under BRD + NTC */}
    <silkscreenpath route={[{ x: -24.3, y: -29.45 }, { x: -20.25, y: -29.45 }]} />
  </group>
)
