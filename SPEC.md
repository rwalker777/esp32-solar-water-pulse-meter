# WaterMeter1 Solar Carrier PCB Specification

## Primary Design Goals
- Clean, reliable water meter reed-switch pulse detection in deep sleep.
- Lowest possible quiescent sleep draw (microamp range). See [Sleep Current Budget](#sleep-current-budget).
- Easy replacement/upgrade of MCU via standard 2x7 Seeed XIAO footprint.
- Single 1S 18650 parallel pack (e.g. 4P) with on-board hardware over-discharge protection (`U_PROT`), hardware UVLO, and I2C state-of-charge/voltage monitoring.
- 12V nominal solar panel charging via MPPT (`CN3791`), plus fallback USB-C battery charging (5V / 2A) on the carrier board.
- Zero-intervention solar recovery after low-battery cutoff or UVLO shutdown.
- Shared I2C bus header (`SDA`/`SCL`) for external peripherals alongside spare XIAO GPIO breakout headers.

## MCU: Seeed Studio XIAO ESP32-C6

Socket: two parallel 1x7 2.54mm **female** headers, 17.78mm center-to-center.

Pinout (top view, USB-C up):

| Pin | Left header | Right header |
|-----|-------------|--------------|
| 1 (USB end) | D0 / GPIO0 | 5V (not connected) |
| 2 | D1 / GPIO1 | GND |
| 3 | D2 / GPIO2 | 3V3 |
| 4 | D3 / GPIO21 | D10 / GPIO18 |
| 5 | D4 / GPIO22 (SDA) | D9 / GPIO20 |
| 6 | D5 / GPIO23 (SCL) | D8 / GPIO19 |
| 7 | D6 / GPIO16 | D7 / GPIO17 |

- Powered only through the `3V3` pin from the carrier LDO. XIAO `5V` and bottom `BAT` pads are left unconnected. No pogo pins.
- The XIAO is mounted with its USB-C facing the bottom board edge (y-) for programming access. Silkscreen "XIAO USB-C" plus an arrow marks the orientation. Because the module is rotated 180°, its left header (D0–D6) lands on the right side of the carrier.
- **Plugging USB-C into the XIAO while it is on the carrier:** XIAO USB 5V feeds only the XIAO's own LDO. The XIAO `5V` and `BAT` pads are unconnected, so USB power never reaches the carrier battery, chargers or protection. The XIAO LDO and the carrier RT9080 then both drive `VCC_3V3` in parallel:
  - Normal case (VBAT ~3.5–4.2V, UVLO on): both regulators sit at ~3.3V and share the load. Neither is damaged, and nothing back-feeds into the battery. Programming and serial logging this way is safe.
  - Low-battery case (VBAT below ~3.5V, where the RT9080 is near dropout, or UVLO has shut it off): the XIAO's 3V3 is higher than the RT9080 input. A small, uncontrolled current can flow back through the RT9080 output stage (body diode) into VBAT, and the ESP32 stays powered while UVLO is meant to hold it off. Harmless for a short programming session, but don't leave USB plugged into the XIAO in the field.
  - Optional hardening (not fitted): a Schottky or ideal-diode in series with the carrier `3V3` feed, or an LDO with reverse-current blocking.

### Board compatibility
The carrier is wired by XIAO **D-number** (board-independent position), not by GPIO number. Any XIAO / QT Py footprint board works with a YAML pin change, plus a jumper change on the XIAO C5. Validated assignments:

| Carrier function | Pin | XIAO C6 | XIAO C3 | XIAO S3 | XIAO C5 | QT Py S2 / S3 | QT Py C3 |
|---|---|---|---|---|---|---|---|
| Pulse in + deep-sleep wake | D1 | GPIO1 ✓ | GPIO3 ✓ | GPIO2 ✓ | GPIO0 ✓ | GPIO17 ✓ | GPIO3 ✓ |
| Solar ADC, `J_ADC_SEL` alternate | D2 | GPIO2 ✓ | GPIO4 ✓ | GPIO3 ✓ | GPIO25 ✗ no ADC | GPIO9 ✓ | GPIO1 ✓ |
| Solar ADC, `J_ADC_SEL` default | D0 | GPIO0 ✓ | GPIO2 ✓ | GPIO1 ✓ | GPIO1 ✓ | GPIO18 ✗ ADC2 | GPIO4 ✓ |
| I2C SDA / SCL | D4 / D5 | 22 / 23 | 6 / 7 | 5 / 6 | 23 / 24 | 7 / 6 | 5 / 6 |

- Every ✓ ADC entry is on ADC1, so it works with WiFi active. ADC2 is unreliable with WiFi on.
- 21V panel Voc gives 2.08V at the ADC, inside the 12dB attenuation range of every chip above (the C3's ~2.5V limit is the tightest).
- I2C can be remapped to any GPIO in ESPHome. The D4/D5 positions are only where the carrier routes it.
- **Default cap position ADC–D0** works on the XIAO C6/C3/S3/C5 and QT Py C3. **QT Py ESP32-S2/S3:** move the cap to ADC–D2 (their D0 is ADC2).
- **XIAO ESP32-C3 caveat:** D0 is GPIO2, a strapping pin. The divider holds it low when the panel is dark. That doesn't affect normal (SPI) boot, but if USB flashing / download mode misbehaves on a C3, move the cap to D2.
- Original-ESP32 QT Py (Pico): D0–D2 are ADC2 only, so the solar ADC won't work with WiFi on. Not recommended.
- SAMD21 / RP2040 XIAO and QT Py boards are mechanically compatible but don't run ESPHome.
- Always check pin 1 (USB end) alignment and the 3V3/GND positions before inserting another board.

## Power Architecture

```
J_SOLAR (12V panel, 17.5Vmp / 21Voc)
  -> SOLAR_IN -> D_SOLAR_REV (SS34, reverse polarity) -> VSOLAR (SMAJ24A TVS + 47uF bulk) -> CN3791 MPPT buck -> D_SOLAR_BLOCK (SS34, in P-FET drain) -> 15uH -> R_CS 68mΩ -> VBAT
J_USBC (5V, 6-pin power-only, 5.1k CC1/CC2)
  -> VBUS -> IP2312 sync buck (2A) -> 1uH -> VBAT
VBAT = J_BATT B_POS (1S 18650 parallel pack)
J_BATT B_NEG -> FS8205A dual N-FET (DW01A controlled) -> GND (board ground)
VBAT -> SSP61CC3302MR UVLO (3.30V falling / ~3.47V rising) -> RT9080-33 EN
VBAT -> RT9080-33 LDO -> VCC_3V3 -> XIAO 3V3, I2C pull-ups, pulse pull-up, headers
VBAT -> MAX17048 fuel gauge (CELL/VDD)
```

### Solar MPPT charger (`U_MPPT`)
- **CN3791** buck MPPT Li-ion charger, SSOP-10, LCSC `C154992`. The previous LCSC numbers `C191944` and `C527664` do not resolve to the CN3791 at LCSC.
- Charge current: `I = 120mV / R_CS`. `R_CS` = 68mΩ 1W 1206 (`C22450694`), giving **~1.76A**. (A 60mΩ part for exactly 2A is not stocked; use 2x 120mΩ in parallel if 2A is required.)
- MPPT setpoint: `Vmp = 1.205V x (1 + R_MPPT1/R_MPPT2)` = 1.205 x (1 + 133k/10k) = **~17.2V** (133k is the nearest stocked E96 value at or below 17.5V; slightly lower also tracks a hot panel better).
- P-channel switch `Q_SW`: AO3401A (`C15127`), driven from `DRV`. CN3791 clamps VGS to about 6.3V typical / 8V max.
- Inductor `L_BUCK`: **15uH, 3A rated / 4A saturation, FXL0630-150-M (`C177243`, 7x6.6mm)**. The previous `C167220` is a 4.7uH part.
- Free-wheel diode `D_BUCK`: SS34 (`C8678`).
- Required support parts per datasheet: 100nF VG-to-VCC (`C_VG`); 120Ω + 220nF COM-to-GND compensation (`R_COM`, `C_COM`); input caps 2x 10uF/50V X7R 1206 (`C531431`) + 100nF; output cap 22uF/25V.
- `CHRG`/`DONE` status outputs are unused and tied to GND (datasheet instruction). Decided: no `CHRG` GPIO. The solar ADC already shows charger state (panel held at the ~17.2V MPPT point while charging, floating to Voc when not), and the fuel gauge's charge rate covers the rest. See [ESPHome.md](ESPHome-configs/ESPHome.md#solar-charger-state-from-the-adc).
- Inductor ripple: ΔIL = VBAT·(1 − VBAT/VCC)/(f·L) ≈ 0.65A at 17.2V/3.7V (~0.37×ICH vs the datasheet's ≤0.3× guideline). Peak ≈ 2.1A stays well under the 3A rating / 4A saturation, so 15uH is acceptable; 22uH would meet the guideline exactly.

### Solar input protection (`D_SOLAR_REV`, `D_SOLAR_TVS`, `C_SOL_BULK`)
- **Reverse polarity:** `D_SOLAR_REV` SS34 in series between the `J_SOLAR` + terminal (`SOLAR_IN`) and `VSOLAR`. Without it a reversed panel puts −Voc (~−21V) on the CN3791 `VCC` (abs min −0.3V) and destroys it. Cost ~0.4V × ~0.5A panel current ≈ 0.2W (~2.4%) at full charge.
- **Hot-plug spike:** a panel connected live through long leads rings against the ceramic input caps and can reach ~2× Voc (~40V), above the CN3791's 30V abs max (the AO3401A is also a 30V part). Two parts on `VSOLAR`, both after `D_SOLAR_REV` so a reversed panel never drives them:
  - `C_SOL_BULK` 47uF/35V aluminum electrolytic (RVT1V470M0605-type, `C2836440`, 6.3×5.4mm, pin 1 = +). Its ESR damps the lead-inductance/ceramic LC (the datasheet recommends electrolytic + ceramic input caps). Placed in the space between `D_SOLAR_TVS` and `Q_SW`, with a ~16mm 1mm-wide run to the VSOLAR rail at the switch source.
  - `D_SOLAR_TVS` SMAJ24A (`C19077541`, SMA, pin 1 = cathode to VSOLAR). Breakdown ≥26.7V sits above a cold 12V panel's Voc (~24.8V at −20°C), so it never conducts in normal use; it clamps what's left of the ringing. (A 22V TVS was rejected: it would conduct panel current on cold mornings.)

### Solar blocking diode (`D_SOLAR_BLOCK`)
- SS34 (`C8678`, SMA, pin 1 = cathode) placed in the **CN3791 datasheet "D1" position, between the P-FET drain and the switch node**.
- Why not on the charger output: a diode after the charger puts ~0.4V between the CN3791 `BAT` sense pin and the cell, so the pack would stop charging around 3.8V.
- Why not ahead of VCC: the battery could still reach VCC through the P-FET body diode, costing ~21uA into VCC plus the MPPT/ADC divider currents at night.
- In the D1 position the entire panel side is unpowered in darkness (battery drain only ~9uA into BAT/CSP). It protects the **battery** from a reversed panel, but not the CN3791 itself; that is `D_SOLAR_REV`'s job (above).

### USB-C backup charger (`U_USB_CHG`)
- **IP2312U_VSET** synchronous buck charger, ESOP-8, LCSC `C605432` (replaces the TP4056, which is linear and limited to 1A).
- Charge current: `ICC = 135000 / R_ICHG` = 135000 / 68k = **~2.0A** (about half the charge time of 1A for a 4P pack). Efficiency is ~94% at 3.7V/2A, so heat stays low.
- `D1` pin open selects a 4.2V cell. `NTC` uses 51k to GND (no thermistor; the pin must not float). `TEST` uses 1k to `USB_BAT`. `D2` is open (no LEDs).
- 1uH inductor, 4.5A/5.3A saturation, FTC252010S1R0MBCA (`C5832356`).
- Input: 10uF (`C_USB_IN`) + 22uF (`C_USB_IN2`, 0805/25V `C45783`) close to VIN, matching the datasheet's C1/C2, plus the datasheet 2Ω/10uF snubber. Output: 2x 22uF + 0.5Ω/22uF damper.
- Thermal: ~0.8W loss at 2A, θJA 60°C/W → ~+48°C die rise. The exposed pad needs GND thermal vias into the bottom pour; tscircuit's DRC rejects vias inside SMD pads, so add 4–5 × 0.3mm via-in-pad at fab review (see Open Items).
- Input protection built in: UVLO 4.5V with input-current foldback (won't collapse weak adapters), OVP 5.6V, 24h charge timer, die over-temperature.
- **Battery-side disconnect (`Q_USB_ISO`).** Removes the IP2312's ~30–50uA battery standby drain when USB is absent.
  - The battery reaches the IP2312 through `BAT` *and* through `L_USB` into `SW` (its internal FET body diode), so the whole charger output net (`USB_BAT`: BAT pin, L_USB, output caps, damper, R_TEST) is isolated, not just the `BAT` pin.
  - `Q_USB_ISO` AONR21321 P-FET (`C541711`, DFN 3x3, 16.5mΩ at 10V, ~25–35mΩ at battery gate drive). Drain = `USB_BAT`, source = `VBAT`. Its body diode conducts charger → battery only.
  - No VBUS: `R_ISO_PU` 1M holds gate = source, so it's off and the battery can't feed the charger.
  - VBUS present: `Q_ISO_DRV` 2N7002 (`C8545`, gate on VBUS with `R_ISO_GPD` 100k pull-down) pulls the gate low through `R_ISO_SER` 100k. Turn-on takes ~0.2ms, so the inrush into the 66uF of output caps stays ~0.5A and can't trip the DW01A short-circuit detector.
  - Loss at 2A ≈ 0.06–0.14W. The drop only exists during constant-current charging; current tapers to near zero in constant-voltage, so the cell still terminates at 4.2V.
  - The solar charger output connects directly to VBAT. Both chargers can safely share VBAT.
- Connector `J_USBC`: 6-pin power-only USB-C receptacle, rated 5V/3A (`C456012`). 5.1k Rd on CC1/CC2 lets any USB-C charger supply up to 3A at 5V. Legacy USB-A-to-C cables advertise only 0.5–1.5A, and the IP2312 input loop then throttles automatically.

### Battery protection (`U_PROT`, `Q_PROT`)
- **DW01A** (`C351410`, SOT-23-6) + **FS8205A** dual N-FET (`C2830320`, SOT-23-6) in the negative lead: `B_NEG` -> FETs -> board `GND`.
- Over-charge 4.30V, over-discharge 2.5V, over-current 150mV across the FET pair (~3A), plus short-circuit protection.
- 100Ω/100nF on VCC (`C_PROT` within 1mm of `U_PROT`), 1k on VM.
- `BATT_NEG` (cell side) and `GND` (protected side) are separate nets. Only `J_BATT` pin 2, `U_PROT` GND/TD, `C_PROT` and `Q_PROT` S1 touch `BATT_NEG`.
- The DW01A has no charge over-current detector, so charge current through the FETs is never cut by U_PROT.
- FS8205A (TECH PUBLIC, SOT-23-6): 19.5mΩ typ at 4.5V / 25mΩ at 2.5V per FET, 6A, θJA 83°C/W. Normal operation (one charger, ≤2A): ~0.18W, ~+15°C.
- **Accepted limitation:** in full sun with USB-C plugged in, both chargers run together (~1.76A + 2A ≈ 3.8A). That's ~0.6–0.8W in the FET pair (+50–65°C). Fine at room temperature but marginal in a hot sealed enclosure. Avoid USB charging in direct sun, or lower `R_ICHG` current if it becomes a problem.

### Hardware UVLO + 3V3 regulator
- **SSP61CC3302MR** (`C277925`, SOT-23, CMOS push-pull, ~1uA): output goes low below 3.30V (falling) and releases at about 3.47V (5% hysteresis). It drives the LDO `EN` directly.
- Why 3.30V (lowered from 3.50V): at this board's tiny average load, the cell voltage is essentially its open-circuit voltage. On a typical 18650 curve, 3.5V OCV is ~5–8% SOC and 3.3V is ~2–3%. So the lower cut-off recovers ~3–5% of the pack (~400–600mAh on a 4P pack, i.e. months of sleep-dominated runtime).
- 3V3 margin at the cut-off (worst case): threshold −2% → VBAT 3.23V; minus ~0.18V RT9080 dropout at a ~350mA WiFi burst (scaled from 0.31V @ 600mA) and ~30mV pack/FET/trace sag → ~3.0V at the ESP32, which equals the ESP32-C6 3.0V minimum. Typical (3.30V) gives ~3.1V. Between ~3.5V and the cut-off, the 3V3 rail tracks VBAT minus dropout instead of holding 3.3V. Keep the ESP32 brown-out detector at its default (~2.7V) so it doesn't trip before the UVLO.
- Reserve below the cut-off: the remaining ~2–3% (~300mAh) against ~15–30uA of residual drain (CN3791, DW01A, MAX17048, UVLO) is about a year before the DW01A 2.5V cut-off. That's plenty of dark-season margin.
- **RT9080-33GJ5** (`C841192`, TSOT-23-5): 600mA, 2uA Iq, 0.31V dropout at 600mA. 10uF in, 22uF out.
- Solar recovery is automatic: as soon as charging lifts VBAT above ~3.47V, the LDO re-enables and the XIAO boots.
- The DW01A 2.5V cut-off is the last-resort backstop below the UVLO.
- Checked limits: SSP61C hysteresis is 2–10% (release 3.37–3.63V; even 2% is far more than the <20mV cell recovery when the ~20mA load drops, so no on/off chatter); VIN abs max 8V; operating temperature −30 to +80°C (keep the enclosure out of direct sun). RT9080 VIN abs max 6.5V; EN logic-high ≥0.9V; the worst-case VBAT (CN3791 OVP 1.07 × 4.2V ≈ 4.5V with the battery cut off) is within range.
- `Q_USB_ISO` AONR21321: VGS(th) −1.3 to −2.3V, so at a 3.7V cell (gate drive ≈ −3.4V through the 1M/100k divider) Rds(on) is an estimated ~35–45mΩ; worst case at a low cell is still <0.2W at 2A.
- (Replaces the XC6120C342, which is effectively unavailable at LCSC.)

### Fuel gauge (`U_FUEL`)
- **MAX17048G+T10** (`C2682616`, TDFN-8 2x2), I2C 0x36. Datasheet pinout: 1 CTG, 2 CELL, 3 VDD, 4 GND, 5 ALRT, 6 QSTRT, 7 SCL, 8 SDA, EP = GND.
- CELL and VDD connect to VBAT, with 100nF decoupling. CTG and QSTRT go to GND. ALRT is left unconnected, by decision:
  - Default alert is `CONFIG.ATHD` = 4% SOC (settable 1–32%); `VALRT` defaults to disabled. The UVLO cuts the 3V3 rail at VBAT 3.30V, roughly 2–3% SOC on a typical 18650 curve. So the default 4% alert would fire only just before the ESP32 goes off, too late to be useful.
  - A wake pin buys nothing anyway: the firmware reads `VCELL`/`SOC` on every report wake (heartbeat, pulse count or pending usage), so it sees a falling battery within one report interval.
  - D3 (the only spare pin that's always free) is GPIO21 on the XIAO C6. That isn't an LP GPIO (LP is GPIO0–7), so it can't wake the C6 from deep sleep.
  - Low battery is handled in firmware instead (warn at `SOC` < 15% or `VCELL` < 3.55V): see [ESPHome.md](ESPHome-configs/ESPHome.md#low-battery-rule).

## Connector Preferences
- **Solar Input (`J_SOLAR`):** board-edge 2-pin `5.08mm` screw terminal (WJ500V-5.08-2P, `C8465`): pin 1 `SOLAR_POS` (+), pin 2 `GND` (-). Wire entry faces outward (y+). Silkscreen: large "+" with "SOLAR" beside pin 1 (square pad), large "-" beside pin 2.
- **Battery Input (`J_BATT`):** board-edge 2-pin `5.08mm` screw terminal (`C8465`): pin 1 `B_POS` (+), pin 2 `B_NEG` (-). Wire entry faces outward (y+), >= 0.85mm edge clearance. Silkscreen: large "+" with "BATT" beside pin 1 (square pad), large "-" beside pin 2. Placed right of centre on the top edge, beside the USB-C charger and the protection FETs, so the charge loops stay short.
- **Battery JST (`J_BATT_JST`):** JST PH 2.0mm 2-pin side-entry (S2B-PH-K-S, `C173752`, rated 2A), on the top edge between `J_SOLAR` and `J_BATT`, plug entry facing outward (y+). Wired in parallel with `J_BATT` (VBAT / BATT_NEG, before the DW01A protection) with 1mm hand-routed traces. Polarity: pin 1 (right) = +, pin 2 (left) = -, marked on the silkscreen. JST battery-lead polarity is **not standardized** between vendors, so check each pack before plugging in. Connect a battery to either `J_BATT` or `J_BATT_JST`, never both at once (that would directly parallel two packs).
- **Carrier USB-C (`J_USBC`):** board-edge 6-pin power-only USB-C receptacle (`C456012`) on the right edge, for 5V/2A battery charging.
- **All other headers (standard `2.54mm` male, straight/vertical):**
  - **Pulse Input (`J_PULSE`):** 1x2 (`PULSE_LINE`, `GND`), right edge. Connects to the reed switch; see the D1 entry under GPIO Mapping for the input circuit.
  - **Shared I2C Bus (`J_I2C_1`, `J_I2C_2`):** two 1x4, pin order **1 3V3, 2 GND, 3 SCL, 4 SDA**; reading down from the USB-C end: SDA, SCL, GND, 3V3 (matches the common AHT20/AHT30/BMP280 module pinout "SDA SCL GND VCC", so a straight 4-wire cable works), each labelled on the silkscreen. Not Qwiic/STEMMA-QT order. They sit as a pair on the **right edge** (J_I2C_2 just below the USB-C, J_I2C_1 ~1.8mm below it), next to the XIAO SDA/SCL pins. (The XIAO's USB-down orientation puts the D-pin column on the carrier's right side.)
  - **Spare XIAO pins (`J_GPIO`):** 1x8 on the left edge. Silkscreen uses board-independent XIAO D-numbers: D3, D6, D7, D8, D9, D10, 3V3, GND (pin 1 = D3, at the USB end). Net names match (`D3`, `D6`, ...). D0/D2 are not repeated here: both are on the `J_ADC_SEL` header, and the one without the jumper cap is free. Together with D1 (pulse) and D4/D5 (I2C headers), every XIAO edge pin is reachable.

## GPIO Mapping (by XIAO pin; C6 GPIO numbers for the ESPHome YAML)
- **D1** (C6 `GPIO1`): water meter reed switch via a field-proven isolated input, with values scaled for low sleep current:
  - `R_METER` 100k from 3V3 to `PULSE_LINE` (the meter side, `J_PULSE` pin 1), and `C_PULSE` 100nF (0805) from `PULSE_LINE` to GND. Time constant 10ms.
  - `R_PULSE` 1M from 3V3 to `PULSE_SIG` (D1). `D_PULSE` 1N4148WS (`C2128`): anode on `PULSE_SIG`, cathode on `PULSE_LINE`.
  - Reed closed: `PULSE_LINE` drops to 0V and D1 is pulled to ~0.6V (logic low). Contact bounce barely recharges the cap, so it is debounced. The diode blocks positive cable transients from reaching D1.
  - Parked magnet (reed held closed): ~36uA total (the original 10k/10k version drew ~660uA). A middle ground between sleep current and noise/moisture immunity; see Pulse cable guidance below.
  - 10ms follows a 0.1 L/pulse meter at full flow (~7 pulses/s). For coarse meters, C_PULSE can be raised to 1uF (100ms, like the original 10k + 10uF).
  - **Pulse cable guidance:** the meter line is ~21kΩ at 60Hz (100nF ∥ 100k), about 80x the original's ~260Ω.
    - Rough maximum lengths before 120V/60Hz pickup reaches the input's undefined zone: bundled with mains (same conduit or cable-tied) ~25m; routed separately (10–20cm from mains) ~500m. Cut these by ~40% for 230V/50Hz.
    - Use a twisted pair or shielded cable for long runs, with the shield grounded at the board end only.
    - A damp connector leaking ~1MΩ only pulls the line to ~3.0V (harmless).
    - Firmware debounce/hold-off ≥20ms (longer than one mains cycle) stops noise on the slow rising edge from double counting.
  - Deep-sleep-wake capable on all supported boards. On the C6, GPIO1 is `LP_GPIO1` (LP IO domain, GPIO0–7), usable as a deep-sleep wake source and by the C6 LP core. On the QT Py S3, D1 is GPIO17 = `RTC_GPIO17`, sampled by the S3 ULP RISC-V (see [ESPHome.md](ESPHome-configs/ESPHome.md)).
- **D0** (C6 `GPIO0`) by default, or **D2** (C6 `GPIO2`) via the `J_ADC_SEL` jumper cap: solar panel voltage divider ADC input (`1M` / `110k` + `100nF` to `GND`). 21V Voc gives 2.08V at the ADC; scale factor is 10.09. The divider is on the panel side, so it draws no battery current at night.
  - `J_ADC_SEL`: 1x3 2.54mm male header + jumper cap (shunt), centre pin = `SOLAR_ADC`. It sits **above the XIAO** (outside the module outline, so the cap is reachable with the XIAO fitted), directly under the divider row (`R_SOLAR_TOP`, `R_SOLAR_BOT`, `C_SOLAR_ADC`). This keeps the VSOLAR / high-impedance part of the path short; only low-impedance runs (100nF at the jumper) go down to D0/D2. Ships with the cap on ADC–D0, marked by a silkscreen bar under ADC + D0. Silkscreen "D2 / ADC / D0". **Rework tap:** with the cap removed, the centre (ADC) pin is the solar divider output, so a board with a GPIO problem can be fly-wired from there to any ADC-capable pin.
- **D4** (C6 `GPIO22`): shared I2C `SDA` (MAX17048 + `J_I2C_1` + `J_I2C_2`), with a single `4.7k` pull-up to `3V3`.
- **D5** (C6 `GPIO23`): shared I2C `SCL`, with a single `4.7k` pull-up to `3V3`.
- **D3, D6, D7, D8, D9, D10** (C6 `GPIO21, 16, 17, 19, 20, 18`): exposed on `J_GPIO`.
- **D0 / D2** (C6 `GPIO0` / `GPIO2`): on `J_ADC_SEL`. The pin the jumper cap selects carries the solar divider; the other one is a free GPIO.

## Sleep Current Budget
Battery drain at night, with no USB, XIAO in deep sleep and reed switch open (typical values):

| Block | Current |
|-------|---------|
| CN3791 BAT/CSP pins (panel side isolated by D1) | ~9 uA |
| IP2312 battery standby (VIN absent) | ~0 uA (isolated by `Q_USB_ISO`; <1uA FET leakage + gate pull-up off) |
| DW01A | ~3 uA |
| SSP61C UVLO | ~1 uA |
| RT9080 LDO | ~2 uA |
| MAX17048 (auto-hibernate) | ~4 uA |
| XIAO ESP32-C6 deep sleep (via 3V3) | ~15 uA (module dependent) |
| **Total** | **~35 uA** (≈0.31 Ah/year, ~0.85 mAh/day) |

- With the reed switch held closed (parked magnet), the 1M pull-up adds 3.3uA. Firmware must also handle this: see [ESPHome.md](ESPHome-configs/ESPHome.md).
- The IP2312 standby drain (~40uA, previously the largest item) is removed by the `Q_USB_ISO` disconnect. The XIAO's deep sleep and the CN3791 are now the largest items.

## Firmware
Firmware (ESPHome configs, LP-core pulse counting, wake/report strategy, energy budget, low-battery rule, solar charger state) lives in [ESPHome-configs/ESPHome.md](ESPHome-configs/ESPHome.md). Ready-made configs: Seeed XIAO ESP32-C6 (`xiao-esp32c6.yaml`) and Adafruit QT Py ESP32-S3 (`qtpy-esp32s3.yaml`, `J_ADC_SEL` cap on ADC–D2).

## Manufacturing Rules (JLCPCB)
- 2-layer FR4, 1.6mm thickness, **65mm x 65mm** outline (55 → 60 → 65mm). The last step spread the existing layout along four cut lines, each opening a 2.5mm gap: between the CN3791 and its diodes; between the USB charger and the USB-C connector, which also separates the DW01A from its FETs; below the terminal row; and below the MPPT/USB band.
- Solid **bottom** `GND` copper pour, plus a top-side `GND` pour so top-side power-return pads tie directly into copper.
- Strict DRC enforcement: zero courtyard overlaps, zero board-edge violations, <1.0mm decoupling cap distance on `U_PROT`.
- Use exact verified JLCPCB/LCSC footprints. ICs, diodes and inductors use the exact EasyEDA footprints imported with `tsci import --jlcpcb --use-exact-footprint` (in `components/parts/`). Keep `0603`/`0805` passives to JLCPCB Basic parts where possible.
- All 2.54mm male headers (`J_I2C_1`, `J_I2C_2`, `J_GPIO`, `J_PULSE`, `J_ADC_SEL`) are standard straight (vertical) headers: the screw terminals are already the tallest parts, so right-angle headers would not lower the profile. Pin labels are custom silkscreen text beside each row (`PinLabels` in `ESP32AndSensors.tsx`) rather than the built-in pinheader labels. The XIAO socket uses straight female headers.
  - Note: tscircuit core currently ignores the `<pinheader rightAngle>` prop (footprint string and BOM part stay vertical). If right-angle headers are ever wanted, pass `footprint="pinrowN_p2.54mm_nopinlabels_rightangle"` explicitly plus a right-angle LCSC part (e.g. PZ254R-11-04P `C492412`).
- Components on top side only (keeps single-sided assembly cost); the bottom side is reserved for the GND pour.
- **Power trace widths:** 2A paths need >= 1.0mm (1oz Cu); 3V3 needs >= 0.5mm. The tscircuit autorouter does not reliably honor width constraints, so the main power paths are **hand-routed** with `PowerTrace` (`components/parts/PowerTrace.tsx`). Waypoints are absolute board coordinates. `fromFrame` must equal the from-component's `[pcbX, pcbY, effective pcbRotation]` . If a part moves, update its `fromFrame` and waypoints.
  - Solar input (1mm): `J_SOLAR`+ (`SOLAR_IN`) -> under the terminal body -> `D_SOLAR_REV` (left of J_SOLAR) -> VSOLAR rail under the terminal -> C_SOL1/2/3 (+ pins up) -> `Q_SW` source. `C_SOL_BULK` + (1mm) -> up and right to the same rail at `Q_SW` source (sharing the x=-23.5 run with the CN3791 VCC feed); `D_SOLAR_TVS` cathode -> `C_SOL_BULK` + (0.6mm); TVS anode -> left board edge -> `C_SOL1` GND (0.5mm). A 0.3mm VSOLAR branch runs from `C_SOL_BULK` + down to y=3.85 and right, between the LDO row and the MPPT/USB band, to the solar ADC divider `R_SOLAR_TOP` (tapped on the way by `R_MPPT1`). This keeps the autorouter from dragging VSOLAR diagonally across the board.
  - MPPT loop (1mm): `Q_SW` drain -> `D_SOLAR_BLOCK` anode; `D_SOLAR_BLOCK` cathode and `D_BUCK` cathode -> `L_BUCK` pin1 (SW); `L_BUCK` pin2 -> straight down to `R_CS`.
  - CN3791 control cluster: `U_MPPT` sits rotated 270° directly left of `R_CS` (right pin column DRV, VCC, CSP, BAT, MPPT faces it). Hand-routed: `CSP`/`BAT` Kelvin pair (0.25mm, see the sense-pair note); MPPT pin -> FB node of the `R_MPPT2`/`R_MPPT1` row underneath (`R_MPPT1` taps the 0.3mm VSOLAR feed at y=3.85; `R_MPPT2`'s GND end is tied to `C_COM`'s GND pad); COM -> `R_COM` -> `C_COM` in a straight line (0.3mm); VG -> `C_VG` (left of the IC); GND/CHRG/DONE tied on the left pad ends. VCC (0.4mm) -> `C_VG` VSOLAR pin -> a y=13.2 run -> the VSOLAR rail beside `Q_SW` source, so the gate-drive return stays on the switch's own source rail instead of the µA ADC feed. `DRV` -> `Q_SW` gate is autorouted (~22mm, 2 vias): the CN3791 pinout puts DRV between VG and VCC, so with `C_VG` across VG–VCC the DRV line can't escape without one layer change.
  - Solar output (1mm): `R_CS` / `C_MPPT_OUT` -> VBAT bus.
  - USB-C (1mm): VBUS1/VBUS2 -> VBUS bar -> IP2312 VIN, with `C_USB_IN` and `C_USB_IN2` tapping it. CC2 runs outboard of the GND1 pad and shell hole to `R_CC2` (0.25mm); CC1 is autorouted. Snubber: VBUS -> `R_USB_SNUB` -> `C_USB_SNUB` (0.5mm). IP2312 SW -> straight down to L_USB; L_USB -> C_USB_OUT1 -> C_USB_OUT2 along the output run.
  - VBUS gate-drive feed (0.3mm): snubber VBUS node -> above the R_TEST/BAT run -> `R_ISO_GPD` -> `Q_ISO_DRV` gate.
  - VBAT bus (1mm): vertical trunk up to `J_BATT` B+. The solar output and the `Q_USB_ISO` sources join it; the USB charger output (`USB_BAT`) runs `C_USB_OUT1` -> `Q_USB_ISO` drain pad. DW01A supply (0.3mm): trunk -> `R_PROT_VCC`, running between the VBUS feed and the protection parts.
  - Battery negative (1mm): `J_BATT` B- -> `Q_PROT` S1. `R_PROT_VM`'s GND end goes straight to `Q_PROT` S2 (0.3mm).
  - 3V3 (0.5mm): `U_LDO` VOUT -> `C_LDO_OUT`, plus a top-layer run to the XIAO `3V3` pin. The `J_GPIO` 3V3 pin taps that run with a straight 0.4mm trace between the XIAO D7/D8 pins. The I2C pull-up feed runs `C_LDO_OUT` -> right -> down to `R_SDA`/`R_SCL`.
  - Pulse input (0.3mm): `D_PULSE` cathode -> `C_PULSE` -> `R_METER` -> `J_PULSE` pin 1 (`PULSE_LINE`).
  - IP2312 `BAT` sense pin (0.5mm) -> VBAT output run. `R_TEST`'s `USB_BAT` end (0.4mm) loops around the left of the IC to the same trace, keeping it off the exposed GND pad.
  - Short 0.3mm GND links the autorouter kept colliding on: `C_USB_DAMP` GND -> `C_USB_IN` GND, and `R_CC1` GND -> `J_USBC` GND2.
  - Signal-level branches of power nets (VBUS snubber, DW01A VCC/GND/TD, UVLO/LDO/fuel gauge taps of VBAT, CN3791 CSP/BAT sense) may be thin; they carry microamps to milliamps.
  - Decoupling-length overrides: `C_USB_IN` and `C_USB_IN2` 15mm; `C_LDO_OUT` 30mm. The `C_LDO_OUT` one is a checker false positive: the cap is 3mm from VOUT.
- CN3791 sense pair (reworked): `R_CS` is beside the IC. `CSP` runs 5.5mm into the gap between the `R_CS` pads and lands on the inner edge of pin 1. `BAT` runs 4.3mm and lands on pin 2. Both run parallel 1mm apart, top layer, with no switch-node copper nearby. Both are true Kelvin taps at the resistor, so bus drop on the 1mm VBAT run to `J_BATT` doesn't enter the current sense. (Previously ~22–25mm, with `CSP` 0.2mm from the `D_BUCK` pad.) Keep the IP2312 input/output caps tight to the IC and its exposed pad.

## Open Items / Verify Before Ordering
- ~~Screw-terminal wire openings face the board edge~~ (confirmed in the dev 3D viewer).
- ~~`J_BATT_JST` plug opening faces the board edge~~ (confirmed).
- Add 4–5 × 0.3mm GND thermal vias in the IP2312 exposed pad at fab review (tscircuit DRC can't express via-in-pad).
- `J_BATT` / `J_BATT_JST` have no reverse-polarity protection. **Accepted risk:** both are clearly marked +/− and the JST is keyed. (The solar input is protected by `D_SOLAR_REV`.)
- ~~Move `R_CS` next to the CN3791~~ (done, see the sense-pair note).
- ~~MAX17048 `ALRT` to a GPIO~~: decided against it (see Fuel gauge).
- ~~CN3791 `CHRG` to a GPIO~~: dropped (no added information; see Solar MPPT charger).
