# WaterMeter1 Solar Carrier PCB Specification

## Primary Design Goals
- Clean, reliable water meter reed-switch pulse detection in deep sleep.
- Lowest possible quiescent sleep draw (microamp range). See [Sleep Current Budget](#sleep-current-budget).
- Easy replacement/upgrade of MCU via standard 2x7 Seeed XIAO footprint.
- Single 1S 18650 parallel pack (e.g. 4P) with on-board hardware over-discharge protection (`U_PROT`), hardware UVLO, and I2C state-of-charge/voltage monitoring.
- 12V nominal solar panel charging via MPPT (`CN3791`), plus fallback USB-C battery charging (5V / 500mA, linear `TP4056`) on the carrier board.
- Zero-intervention solar recovery after low-battery cutoff or UVLO shutdown.
- Shared I2C bus header (`SDA`/`SCL`) for external peripherals alongside spare XIAO GPIO breakout headers.

## MCU: Seeed Studio XIAO ESP32-C6

Socket: two parallel 1x7 2.54mm **female** headers, **15.24mm (0.6") center-to-center** (`J_XIAO_L`/`J_XIAO_R` at x = ±7.62). This is the through-hole spacing in Seeed's `XIAO-ESP32-C6-DIP` KiCad footprint (holes at ±7.62mm). 17.78mm is the module's outer width, not its pin spacing (an earlier revision used 17.78mm, and the XIAO would not have fitted).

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

### Recommended MCU: one with a low-power co-processor (XIAO ESP32-C6)
**Use an ESP32 with a ULP / LP core. The XIAO ESP32-C6 is the reference board, and it is far more reliable and power-efficient for this job than a chip without one.**
- **With an LP core (C6 LP core, S3 ULP RISC-V):** the co-processor counts every pulse while the main CPU sleeps, and keeps counting while it boots and runs WiFi. The main CPU wakes only to report, so pulses are never missed and each one costs only a few nAh. Ready-made configs: `xiao-esp32c6.yaml` (LP core, interrupt-driven) and `qtpy-esp32s3.yaml` (ULP RISC-V, also interrupt-driven). See [ESPHome.md](ESPHome-configs/ESPHome.md).
- **Without one (ESP32-C3):** the main CPU has to wake from deep sleep on every pulse. That's ~30mA for ~0.2s (~1.5–2uAh) per pulse. At 0.1 L/pulse and 500 L/day it's ~5000 wakes, or ~8mAh/day: about 8× the whole board's sleep floor (~1.0mAh/day). Edges that arrive during boot can also be missed, so the count drifts low under steady flow.
- The C5 and S2 also have low-power cores, but there is no ready-made config for them.

## Power Architecture

```
J_SOLAR (12V panel, 17.5Vmp / 21Voc)
  -> SOLAR_IN -> D_SOLAR_REV (SS34, reverse polarity) -> VSOLAR (SMAJ24A TVS + 47uF bulk) -> CN3791 MPPT buck -> D_SOLAR_BLOCK (SS34, in P-FET drain) -> 15uH -> R_CS 68mΩ -> VBAT
J_USBC (5V, 6-pin power-only, 5.1k CC1/CC2)
  -> VBUS -> TP4056 linear charger (500mA) -> VBAT
VBAT = J_BATT B_POS (1S 18650 parallel pack)
J_BATT B_NEG -> FS8205A dual N-FET (DW01A controlled) -> GND (board ground)
VBAT -> SSP61CC3302MR UVLO (3.30V falling / ~3.47V rising) -> RT9080-33 EN
VBAT -> RT9080-33 LDO -> VCC_3V3 -> XIAO 3V3, I2C pull-ups, pulse pull-up, headers
VBAT -> MAX17048 fuel gauge (CELL/VDD)
VBAT -> MCP6547 NTC charge guard (always on; on-board or off-board NTC via J_NTC) -> CHG_INH -> CN3791 MPPT pin + TP4056 CE (stop both chargers <~1°C / >~43°C)
```

### Solar MPPT charger (`U_MPPT`)
- **CN3791** buck MPPT Li-ion charger, SSOP-10, LCSC `C154992`. The previous LCSC numbers `C191944` and `C527664` do not resolve to the CN3791 at LCSC.
- Charge current: `I = 120mV / R_CS`. `R_CS` = 68mΩ 1W 1206 (`C22450694`), giving **~1.76A**. (A 60mΩ part for exactly 2A is not stocked; use 2x 120mΩ in parallel if 2A is required.)
- MPPT setpoint: `Vmp = 1.205V x (1 + R_MPPT1/R_MPPT2)` = 1.205 x (1 + 100k/7.5k) = **~17.3V**, just under the panel's 17.5V Vmp (slightly lower also tracks a hot panel better). Both are JLC basic parts (`C25803`, `C23234`); the earlier 133k/10k pair gave 17.2V but 133k is an extended part (a $3 loading fee for one resistor).
- P-channel switch `Q_SW`: AO3401A (`C15127`), driven from `DRV`. CN3791 clamps VGS to about 6.3V typical / 8V max.
- Inductor `L_BUCK`: **15uH, 3A rated / 4A saturation, FXL0630-150-M (`C177243`, 7x6.6mm)**. The previous `C167220` is a 4.7uH part.
- Free-wheel diode `D_BUCK`: SS34 (`C8678`).
- Required support parts per datasheet: 100nF VG-to-VCC (`C_VG`); 120Ω + 220nF COM-to-GND compensation (`R_COM`, `C_COM`); input caps 2x 10uF/50V X7R 1206 (`C531431`) + 100nF; output cap 22uF/25V X5R 1206 (`C_MPPT_OUT`, Samsung CL31A226KAHNNNE `C12891`, basic).
- `CHRG`/`DONE` status outputs are unused and tied to GND (datasheet instruction). Decided: no `CHRG` GPIO. The solar ADC already shows charger state (panel held at the ~17.3V MPPT point while charging, floating to Voc when not), and the fuel gauge's charge rate covers the rest. See [ESPHome.md](ESPHome-configs/ESPHome.md#solar-charger-state-from-the-adc).
- Inductor ripple: ΔIL = VBAT·(1 − VBAT/VCC)/(f·L) ≈ 0.65A at 17.2V/3.7V (~0.37×ICH vs the datasheet's ≤0.3× guideline). Peak ≈ 2.1A stays well under the 3A rating / 4A saturation, so 15uH is acceptable; 22uH would meet the guideline exactly.
- Temperature inhibit: `D_INH_MPPT` (1N4148WS `C2128`, basic), anode on the `MPPT` divider node, cathode on `CHG_INH`. When the [battery-temperature guard](#battery-temperature-charge-guard-u_temp) pulls `CHG_INH` low, the `MPPT` pin is clamped to ~0.5V (well below its 1.205V reference), so the CN3791 sees a collapsed panel and cuts the charge current. The clamp current (~0.2mA through `R_MPPT1` at Voc) comes from the panel, not the battery. `C_INH` (100nF, beside the diode) holds `CHG_INH` at low impedance at the switching frequency, so the long `CHG_INH` run can't couple switch-node noise into `MPPT` through the diode capacitance. When the guard is off, the diode is reverse-biased and leaks only nA (a negligible setpoint shift).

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

### Solar panel compatibility
The front end isn't tied to one panel. Any panel inside this envelope works after one resistor change (`R_MPPT1`) and a firmware recalibration:
- **Voc at the coldest expected temperature ≤ ~24V.** `D_SOLAR_TVS` (SMAJ24A) starts conducting at 26.7V min, and the CN3791's abs max is 30V. A "12V" silicon panel (~21V Voc, ~24.8V at −20°C) is already at this limit. 24V-class panels (36–44V Voc) need a different charger and TVS.
- **Vmp ≥ ~6V.** The CN3791 is a buck charger, so the panel has to stay above the 4.2V float plus the P-FET, `D_SOLAR_BLOCK` (~0.4V), inductor and `R_CS` drops.
- **MPPT setpoint:** `R_MPPT1 = 7.5k × (Vmp / 1.205 − 1)`, using the nearest E96 value at or below. For example: Vmp 17.5V → 100k (fitted, 17.27V); 14V → 78.7k; 9V → 47.5k; 6V → 29.4k. Prefer a JLC basic value (or change `R_MPPT2` too) to avoid a $3 extended-part fee.
- **Output power is capped**, not the panel: 1.76A × ~4V ≈ 7W into the battery. A bigger panel only helps in poor light.
- **Firmware:** the [charger-state bands](ESPHome-configs/ESPHome.md#solar-charger-state-from-the-adc) (16.5–18.3V) assume the ~17.3V setpoint; move them with the panel. The 1M/110k ADC divider suits any Voc ≤ ~24V (24V → 2.4V at the ADC; the XIAO C3's ~2.5V ADC limit is the tightest).

### USB-C backup charger (`U_USB_CHG`)
- **TP4056-42-ESOP8** linear Li-ion charger, LCSC `C16581` (a JLC basic part, so no extended-part fee).
- Replaces the IP2312U_VSET 2A synchronous buck charger.
  - The IP2312 block was 23 parts and ~$0.80 per board, plus ~$12–18 per order in JLC extended-part fees. The TP4056 block is 9 parts and ~$0.20.
  - Trade-off: 500mA instead of 2A. A full charge of a 4P pack (~12Ah) takes ~24h instead of ~6h. USB-C is only a fallback (first charge, or rescue after a long dark spell); solar is the main source.
- Charge current: `IBAT = 1200 / R_PROG` = 1200 / 2.4k = **500mA**. Float 4.2V ±1%. Below 2.9V it trickle-charges at 1/10 current. It terminates at C/10 (50mA) and recharges below 4.05V. There is no safety timer.
- Thermal: it's linear, so loss = (VBUS − VBAT) × I.
  - ~0.65W at a 3.7V cell; 1.0W worst case at a 3.0V cell.
  - Thermal regulation folds the current back at ~120°C die, so a hot enclosure slows charging instead of damaging the part.
  - The exposed pad has **6 GND thermal vias** in the footprint (`TP4056_42_ESOP8.tsx`): a 3×2 grid at 1mm pitch, 0.3mm drill / 0.6mm pad, all inside the pad, tied solid into the bottom GND pour. They're mask-tented on the bottom to limit solder wicking. At JLC they cost nothing extra: 0.3mm is a standard drill, via count isn't priced, and they're open (not epoxy-filled).
  - Don't raise the current to 1A (`R_PROG` 1.2k) without better heatsinking: that's ~1.3W.
- Pins:
  - `TEMP` to GND: disables the TP4056's own NTC input. Its window is set by fractions of VCC (VBUS), so it can't also guard the solar charger. The board's own [battery-temperature guard](#battery-temperature-charge-guard-u_temp) covers both chargers instead.
  - `CE`: pulled up to VBUS by `R_CE` 100k (basic). The temperature guard pulls it low through `D_INH_CE` (1N4148WS, cathode on `CHG_INH`) to stop USB charging. `CE` is a TTL-level input; the diode leaves it at ~0.5V.
  - `CHRG` drives the charge LED (below). `STDBY` is unused.
- **Charge LED (`LED_CHG`):** red 0603 (`C2286`, basic) + `R_LED` 1k (basic) from VBUS to the open-drain `CHRG` pin, ~3mA. It is **on while USB-charging** and off when the pack is full, when USB is unplugged, or when the temperature guard is holding charging off. It is powered from VBUS, so it costs no battery current. There is no solar charge LED: a panel LED would light all day, and the solar state is already in the ADC reading.
- Battery drain with VBUS absent: the TP4056 sleep mode draws ~1uA typ (±2uA max) from `BAT`. The IP2312's battery-side disconnect (`Q_USB_ISO`, `Q_ISO_DRV` and three resistors) is no longer needed.
- Input: `C_USB_IN` 10uF at VCC, plus the 2Ω/10uF RC snubber (`R_USB_SNUB`, `C_USB_SNUB`) against hot-plug ringing (TP4056 VCC abs max 8V).
- Output: `C_USB_BAT` 10uF at `BAT` (datasheet).
- The TP4056 output connects directly to VBAT, like the solar charger's. Both chargers can safely share VBAT: each regulates its own current, and both float at 4.2V.
- Connector `J_USBC`: 6-pin power-only USB-C receptacle (`C456012`). 5.1k Rd on CC1/CC2. 500mA is within default USB power, so any USB-C charger or legacy A-to-C cable works.

### Battery protection (`U_PROT`, `Q_PROT`)
- **DW01A** (`C351410`, SOT-23-6) + **FS8205A** dual N-FET (`C2830320`, SOT-23-6) in the negative lead: `B_NEG` -> FETs -> board `GND`.
- Over-charge 4.30V, over-discharge 2.5V, over-current 150mV across the FET pair (~3A), plus short-circuit protection.
- 100Ω/100nF on VCC (`C_PROT` within 1mm of `U_PROT`), 1k on VM.
- `BATT_NEG` (cell side) and `GND` (protected side) are separate nets. Only `J_BATT` pin 2, `U_PROT` GND/TD, `C_PROT` and `Q_PROT` S1 touch `BATT_NEG`.
- The DW01A has no charge over-current detector, so charge current through the FETs is never cut by U_PROT.
- FS8205A (TECH PUBLIC, SOT-23-6): 19.5mΩ typ at 4.5V / 25mΩ at 2.5V per FET, 6A, θJA 83°C/W. Normal operation (one charger, ≤2A): ~0.18W, ~+15°C.
- Both chargers together (full sun with USB-C plugged in): ~1.76A + 0.5A ≈ 2.3A, ~0.24W in the FET pair (~+20°C). (The old 2A USB charger allowed 3.8A and ~0.7W here, marginal in a hot enclosure; that limitation is gone.)

### Hardware UVLO + 3V3 regulator
- **SSP61CC3302MR** (`C277925`, SOT-23, CMOS push-pull, ~1uA): output goes low below 3.30V (falling) and releases at about 3.47V (5% hysteresis). It drives the LDO `EN` directly.
- Why 3.30V (lowered from 3.50V): at this board's tiny average load, the cell voltage is essentially its open-circuit voltage. On a typical 18650 curve, 3.5V OCV is ~5–8% SOC and 3.3V is ~2–3%. So the lower cut-off recovers ~3–5% of the pack (~400–600mAh on a 4P pack, i.e. months of sleep-dominated runtime).
- 3V3 margin at the cut-off (worst case): threshold −2% → VBAT 3.23V; minus ~0.18V RT9080 dropout at a ~350mA WiFi burst (scaled from 0.31V @ 600mA) and ~30mV pack/FET/trace sag → ~3.0V at the ESP32, which equals the ESP32-C6 3.0V minimum. Typical (3.30V) gives ~3.1V. Between ~3.5V and the cut-off, the 3V3 rail tracks VBAT minus dropout instead of holding 3.3V. Keep the ESP32 brown-out detector at its default (~2.7V) so it doesn't trip before the UVLO.
- Reserve below the cut-off: the remaining ~2–3% (~300mAh) against ~15–30uA of residual drain (CN3791, DW01A, MAX17048, UVLO) is about a year before the DW01A 2.5V cut-off. That's plenty of dark-season margin.
- **RT9080-33GJ5** (`C841192`, TSOT-23-5): 600mA, 2uA Iq, 0.31V dropout at 600mA. 10uF in, 22uF out.
- Solar recovery is automatic: as soon as charging lifts VBAT above ~3.47V, the LDO re-enables and the XIAO boots.
- The DW01A 2.5V cut-off is the last-resort backstop below the UVLO.
- Checked limits: SSP61C hysteresis is 2–10% (release 3.37–3.63V; even 2% is far more than the <20mV cell recovery when the ~20mA load drops, so no on/off chatter); VIN abs max 8V; operating temperature −30 to +80°C (keep the enclosure out of direct sun). RT9080 VIN abs max 6.5V; EN logic-high ≥0.9V; the worst-case VBAT (CN3791 OVP 1.07 × 4.2V ≈ 4.5V with the battery cut off) is within range.
- (Replaces the XC6120C342, which is effectively unavailable at LCSC.)

### Fuel gauge (`U_FUEL`)
- **MAX17048G+T10** (`C2682616`, TDFN-8 2x2), I2C 0x36. Datasheet pinout: 1 CTG, 2 CELL, 3 VDD, 4 GND, 5 ALRT, 6 QSTRT, 7 SCL, 8 SDA, EP = GND.
- CELL and VDD connect to VBAT, with 100nF decoupling. CTG and QSTRT go to GND. ALRT is left unconnected, by decision:
  - Default alert is `CONFIG.ATHD` = 4% SOC (settable 1–32%); `VALRT` defaults to disabled. The UVLO cuts the 3V3 rail at VBAT 3.30V, roughly 2–3% SOC on a typical 18650 curve. So the default 4% alert would fire only just before the ESP32 goes off, too late to be useful.
  - A wake pin buys nothing anyway: the firmware reads `VCELL`/`SOC` on every report wake (heartbeat or usage), so it sees a falling battery within one report interval.
  - D3 (the only spare pin that's always free) is GPIO21 on the XIAO C6. That isn't an LP GPIO (LP is GPIO0–7), so it can't wake the C6 from deep sleep.
  - Low battery is handled in firmware instead (power modes that cut reporting back; alert in HA on Battery Level < 15%): see [ESPHome.md](ESPHome-configs/ESPHome.md#low-battery-rule).

### Battery-temperature charge guard (`U_TEMP`)
Charging Li-ion below 0°C plates lithium and permanently damages the cells, and most 18650s are rated ≤45°C for charging. Neither charger checks the pack temperature itself, and an ESP32-driven inhibit wouldn't work because the ESP32 is asleep most of the time. So a small always-on comparator does it, with a thermistor fitted on the board so every unit is protected out of the box.
- **Always on.** There is no enable jumper (an earlier revision's `JP_NTC` was removed). It costs ~6uA (see Sleep Current Budget). In a temperate underground pit it simply never trips.
- **Sensor selection on `J_NTC`** (1x3 2.54mm, bottom-left edge, same `C7430359` header part as `J_ADC_SEL`; silk "BRD / NTC / GND"):
  - Pin 1 `BRD` = on-board thermistor, pin 2 `NTC` = `NTC_SENSE` (the comparator input), pin 3 = GND.
  - **Default: jumper cap on 1–2** (marked by the silk bar under BRD + NTC) = on-board thermistor `RT_BRD`.
  - **Off-board probe:** remove the cap and plug a 100k B3950 probe (the common 10mm epoxy-bead or lug type, not polarized) onto **2–3**. The probe and the cap both need pin 2, so they can't be fitted together. This is deliberate: with both fitted, two thermistors in parallel would read ~14°C warm at 0°C and allow charging a frozen pack.
  - **Fit the cap before the first charge.** JLC doesn't fit jumper caps (same as `J_ADC_SEL`). With no cap and no probe the input is open, reads "very cold", and both chargers stay off (fail-safe). The USB charge LED staying dark with USB plugged in is the symptom.
- **On-board thermistor (`RT_BRD`):** 100k 1% B3950 0603 (SDNT1608X104F3950FTF, `C919169`, extended), at (−19, −14.5): about 13mm from the left edge, 18mm from the bottom edge and ~20mm from the charger parts. The board sits directly above the pack.
  - Footprint: `RT_BRD` itself is a plain 0603 (two pads only), so its pick-and-place centroid is the part's own centre. The thermal path is a separate copper-only footprint, **`HS_NTC`** (`isSmt={false}`, `doNotPlace`, `bomDisabled`: it is not in the BOM or the CPL file). `HS_NTC` holds a solder-masked top tab, joined to `RT_BRD` pin 1 by a 0.8mm trace, plus 4 tented 0.3mm vias down to a **5×5mm solder-masked bottom copper island**. Everything is on `NTC_ONB`, not GND, so the bottom GND pour (which spreads charger heat) keeps its clearance. The mask stays on (bare copper would corrode in a damp pit; the ~20µm mask barely affects heat flow).
  - Why two footprints: tscircuit puts solder paste on both sides of every plated hole in a part that has SMD pads, even when the hole is mask-covered. With the vias inside the 0603 footprint, the stencil would have printed paste onto the mask over the vias (loose solder balls after reflow) and added bottom-paste openings. Board-level `<via>`s can't be used either: tscircuit's placement DRC rejects a via overlapping an SMD pad, even on the same net.
  - **Thermal gap pad (not on the BOM):** a 10×10mm electrically insulating silicone gap pad (1–3 W/m·K) between the island and the pack. Pick a thickness of the board-to-pack gap plus ~20–30% compression (typically 3–5mm, set by the through-hole pin tails and whatever insulating sheet or standoffs are used). The nearest through-hole pins are outside the 10×10mm footprint, so the pin tails don't hold the pad off the board.
  - **Accuracy limit:** a board-mounted sensor follows the enclosure air faster than a ~200g pack does. On a cold sunny morning it can read a few degrees warmer than the cells, so charging may start while the pack is still slightly below 0°C. The trip points are deliberately not offset for this. **Where cold charging is a real concern** (above-ground or shallow installs in freezing climates), fit the off-board probe directly on the cells.
- **Circuit (ratiometric, so VBAT's level doesn't matter):**
  - `NTC_VDD` = VBAT via a `R_NTCF` 10k / `C_NTCF` 1uF filter.
  - Sense: `R_NTC_TOP` 1M from `NTC_VDD` to `NTC_SENSE`, NTC from `NTC_SENSE` to GND, `C_NTC` 100nF.
  - Thresholds from the same supply: `NTC_VDD` – `R_THC` 2M – `TH_COLD` – `R_THM` 510k – `TH_HOT` – `R_THH` 120k – GND, with 100nF on each tap (`C_THC`, `C_THH`).
  - `U_TEMP`: **MCP6547T-E/MS** (`C145592`, MSOP-8, extended), dual nano-power comparator with open-drain outputs and built-in hysteresis. Channel A (hot): + `NTC_SENSE`, − `TH_HOT`. Channel B (cold): + `TH_COLD`, − `NTC_SENSE`. Its outputs are wired-OR onto `CHG_INH` (low = inhibit). The open-drain outputs have no clamp diode to VDD, so `CHG_INH` can sit at VBUS level while the guard is unpowered.
  - `CHG_INH` stops the CN3791 through `D_INH_MPPT` (see Solar MPPT charger) and the TP4056 through `D_INH_CE` (see USB-C backup charger).
- **Trip points:** cold at NTC/(1M + NTC) = 0.2395 (NTC = 315k) → **+1.2°C**; hot at 0.0456 (NTC = 47.8k) → **42.6°C**. Both sit ~1–2°C inside the 0–45°C limits to cover resistor and B-value tolerance. Charging resumes automatically once the pack is back inside the window.
- **Current:** NTC divider ~3.4uA (2.8–3.5uA across 0–45°C, set mostly by the 1M) + threshold string 1.4uA + comparator ~1.2uA ≈ **6uA**, around the clock.
- **No firmware read-out of the NTC, by decision.** An earlier revision had a `JP_TEMP` solder jumper linking `NTC_SENSE` to D2. It was removed: D2 is also a `J_ADC_SEL` position, and bridging it with the cap on ADC–D2 (QT Py S3) would put the solar divider onto the NTC node and shift the guard's trip points. The pulse input can't give up D1 to free an ADC pin either: see [GPIO Mapping](#gpio-mapping-by-xiao-pin-c6-gpio-numbers-for-the-esphome-yaml). For pack-temperature telemetry, tape a DS18B20 to the pack on a `J_GPIO` pin (digital 1-Wire, no ADC needed): see [ESPHome.md](ESPHome-configs/ESPHome.md#pack-temperature-optional).
- **Verify on the bench before trusting it** (see Open Items): with `CHG_INH` pulled low, the CN3791 drops to zero charge current and the TP4056 stops (CE at ~0.5V).

## Connector Preferences
- **Solar Input (`J_SOLAR`):** board-edge 2-pin `5.08mm` screw terminal (WJ500V-5.08-2P, `C8465`): pin 1 `SOLAR_POS` (+), pin 2 `GND` (-). Wire entry faces outward (y+). Silkscreen: large "+" with "SOLAR" beside pin 1 (square pad), large "-" beside pin 2.
- **Battery Input (`J_BATT`):** board-edge 2-pin `5.08mm` screw terminal (`C8465`): pin 1 `B_POS` (+), pin 2 `B_NEG` (-). Wire entry faces outward (y+), >= 0.85mm edge clearance. Silkscreen: large "+" with "BATT" beside pin 1 (square pad), large "-" beside pin 2. Placed right of centre on the top edge, beside the protection FETs, so the battery-negative loop stays short. The VBAT bus runs straight down from B+ to both chargers.
- **Battery JST (`J_BATT_JST`):** JST PH 2.0mm 2-pin side-entry (S2B-PH-K-S, `C173752`, rated 2A), on the top edge between `J_SOLAR` and `J_BATT`, plug entry facing outward (y+). Wired in parallel with `J_BATT` (VBAT / BATT_NEG, before the DW01A protection) with 1mm hand-routed traces. Polarity: pin 1 (right) = +, pin 2 (left) = -, marked on the silkscreen. JST battery-lead polarity is **not standardized** between vendors, so check each pack before plugging in. Connect a battery to either `J_BATT` or `J_BATT_JST`, never both at once (that would directly parallel two packs).
- **Battery fuse (add in the harness):** the board has **no fuse**. A 4P 18650 pack can source tens of amps into a fault, and the DW01A short-circuit trip is the only protection. Put an inline **3–5A fuse** (blade or glass holder) in the pack's B+ lead, as close to the pack as possible. 3A clears both chargers at once (~2.3A max) with margin.
- **Carrier USB-C (`J_USBC`):** board-edge 6-pin power-only USB-C receptacle (`C456012`) on the right edge, for 5V/500mA battery charging through the TP4056. Placed at x=27.6: the shell's front face (x = pcbX + 4.9 = 32.5) is **flush with the board edge** (32.5), so the plug's overmold can't hit the PCB edge before full insertion. ±0.1mm either way is fine. `allowOffBoard` keeps the edge-touching body from tripping the outside-board check. (It was 0.4mm recessed at x=27.2.)
- **All other headers (standard `2.54mm` male, straight/vertical):**
  - **Pulse Input (`J_PULSE`):** 1x2 (`PULSE_LINE`, `GND`), bottom edge right of the XIAO USB-C at x≈21 (pin 1 = `PULSE_LINE`, left), ~4mm clear of the bottom-right mounting hole's keep-out so a screwdriver or standoff doesn't foul the plug. Connects to the reed switch; see the D1 entry under GPIO Mapping for the input circuit.
  - **Shared I2C Bus (`J_I2C_1`, `J_I2C_2`):** two 1x4, pin order **1 3V3, 2 GND, 3 SCL, 4 SDA**; reading down from the USB-C end: SDA, SCL, GND, 3V3 (matches the common AHT20/AHT30/BMP280 module pinout "SDA SCL GND VCC", so a straight 4-wire cable works), each labelled on the silkscreen. Not Qwiic/STEMMA-QT order. They sit as a pair on the **right edge** (J_I2C_2 ~3.7mm below the USB-C, J_I2C_1 ~3.8mm below J_I2C_2), next to the XIAO SDA/SCL pins. For what modules cost in sleep current, see [I2C Peripherals](#i2c-peripherals). (The XIAO's USB-down orientation puts the D-pin column on the carrier's right side.)
  - **Thermistor select (`J_NTC`):** 1x3 (`NTC_ONB`, `NTC_SENSE`, `GND`), bottom edge left of centre, `C7430359`. Cap on 1–2 = on-board thermistor (default); probe on 2–3 = off-board. See [Battery-temperature charge guard](#battery-temperature-charge-guard-u_temp).
  - **Spare XIAO pins (`J_GPIO`):** 1x8 on the left edge, above the bottom-left mounting hole (pins at y −23.16..−5.38). BOM part: straight 1x8 2.54mm male header `C358689` (pinned explicitly; the auto-picked part was a 2x4 SMD header). Silkscreen uses board-independent XIAO D-numbers: D3, D6, D7, D8, D9, D10, 3V3, GND (pin 1 = D3, at the USB end). Net names match (`D3`, `D6`, ...). D0/D2 are not repeated here: both are on the `J_ADC_SEL` header, and the one without the jumper cap is free. Together with D1 (pulse) and D4/D5 (I2C headers), every XIAO edge pin is reachable.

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
  - Deep-sleep-wake capable on all supported boards. On the C6, GPIO1 is `LP_GPIO1` (LP IO domain, GPIO0–7), usable as a deep-sleep wake source and by the C6 LP core. On the QT Py S3, D1 is GPIO17 = `RTC_GPIO17`, whose transitions start the S3 ULP RISC-V (see [ESPHome.md](ESPHome-configs/ESPHome.md)).
- **D0** (C6 `GPIO0`) by default, or **D2** (C6 `GPIO2`) via the `J_ADC_SEL` jumper cap: solar panel voltage divider ADC input (`1M` / `110k` + `100nF` to `GND`). 21V Voc gives 2.08V at the ADC; scale factor is 10.09. The divider is on the panel side, so it draws no battery current at night.
  - `J_ADC_SEL`: 1x3 2.54mm male header + jumper cap (shunt), centre pin = `SOLAR_ADC`. It sits **above the XIAO** (outside the module outline, so the cap is reachable with the XIAO fitted). The divider row (`R_SOLAR_TOP`, `R_SOLAR_BOT`, `C_SOLAR_ADC`) sits under the MPPT cluster, on the same short VSOLAR feed as `R_MPPT1`. `C_SOLAR_ADC` is right at the divider, so the high-impedance node is only a few mm long. The autorouted run to the jumper is low-impedance, so its length and vias don't matter. Ships with the cap on ADC–D0, marked by a silkscreen bar under ADC + D0. Silkscreen "D2 / ADC / D0". **Rework tap:** with the cap removed, the centre (ADC) pin is the solar divider output, so a board with a GPIO problem can be fly-wired from there to any ADC-capable pin.
- **D4** (C6 `GPIO22`): shared I2C `SDA` (MAX17048 + `J_I2C_1` + `J_I2C_2`), with a single `4.7k` pull-up to `3V3`.
- **D5** (C6 `GPIO23`): shared I2C `SCL`, with a single `4.7k` pull-up to `3V3`.
- **D3, D6, D7, D8, D9, D10** (C6 `GPIO21, 16, 17, 19, 20, 18`): exposed on `J_GPIO`.
- **D0 / D2** (C6 `GPIO0` / `GPIO2`): on `J_ADC_SEL`. The pin the jumper cap selects carries the solar divider; the other one is a free GPIO.
- **Why the pulse stays on D1:** on the XIAO C6, D0, D1 and D2 are the only edge pins that are LP GPIOs (GPIO0–7). The LP core can only watch LP GPIOs, so the pulse input must be on one of them. They are also the only ADC pins, so with the pulse on D1 and the solar divider on D0 or D2, one ADC pin is left free. Analog add-ons should use that one, or move to I2C/1-Wire.

## I2C Peripherals
> **Warning: 3.3V peripherals only.** The carrier has **no 5V rail**. The `3V3` pin on `J_I2C_1`, `J_I2C_2` and `J_GPIO` is the always-on 3.3V battery rail. The ESP32 pins are **not 5V tolerant**. Don't connect 5V-only modules, modules that need 5V on VIN, or anything with 5V logic levels or 5V pull-ups.
>
> **Remove module LEDs.** A power LED on a breakout typically draws 1–3mA, all day, every day. That is 25–75× the whole board's sleep current and will drain the pack in weeks. Desolder the LED (or cut its trace) on every module before connecting it. Prefer modules without a voltage regulator, or with a low-Iq one (see below).

The I2C headers' `3V3` pin is the always-on RT9080 rail. It stays up while the XIAO deep-sleeps; only the UVLO turns it off. So every module on `J_I2C_1`/`J_I2C_2` draws its standby current 24/7, on top of the ~41uA floor.

| Sensor | Bus / address | Sleep | Per reading | Notes |
|---|---|---|---|---|
| AHT20 / AHT30 (T/RH) | I2C 0x38 | ~0.25uA | ~1mA for ~80ms | Fine. Slow conversion. |
| SHT40 / SHT45 (T/RH) | I2C 0x44 | ~0.1uA | ~0.3–0.5mA for ≤10ms | Lowest-energy T/RH option. |
| BMP280 / BME280 (P, T, RH) | I2C 0x76 / 0x77 | ~0.1uA | <1mA for a few ms (forced mode) | |
| DS18B20 (T only) | 1-Wire, spare GPIO + 4.7k | ~1uA | ~1.5mA for 750ms | For an outdoor probe on a long cable. |

Typical datasheet figures; measure the real module.
- **Readings are negligible.** One AHT30 reading (~1mA × 80ms) is ~0.02uAh; one WiFi report wake is ~100–150uAh. Read the sensor once per report wake (`update_interval: never` plus a `component.update`, as in the commented AHT block in `xiao-esp32c6.yaml`).
- **The module costs more than the chip:**
  - **Power LED:** typically 1–3mA, i.e. 25–75× the whole board's sleep floor (~24–72mAh/day vs ~1.0mAh/day). Remove it or cut its trace.
  - **On-board regulator:** a low-Iq LDO (XC6206/662K, ~1uA) is fine. An AMS1117-class regulator (~5mA quiescent) will flatten the pack. Prefer 3.3V-only modules, or bypass the regulator.
  - **Pull-ups:** modules usually add 4.7k–10k to their own VCC. That's harmless in sleep (the bus idles high) and only stiffens the bus. With more than about two modules attached, remove the extras so the total stays ≥ ~1.5k (the 3mA I2C sink limit).
- **Don't power-switch a sensor on the shared bus.** The carrier's always-on 4.7k pull-ups would back-power an unpowered sensor through its SDA/SCL clamp diodes (~0.5mA per line). Switching the pull-ups off isn't an option either: holding SDA and SCL low for >2.5s puts the MAX17048 into sleep mode, and it stops tracking solar charge. A sensor that must be power-switched needs its own bus on spare GPIOs, with its pull-ups on the switched supply.
- **Addresses:** MAX17048 is 0x36, so none of the sensors above conflict.
- **Cable length:** 4.7k pull-ups at 100kHz are good for ~1m of cable. For a remote sensor, drop to 10–50kHz (`frequency:` in ESPHome) or use a bus extender (e.g. P82B715). For temperature only, use a 1-Wire DS18B20.
- **Placement:** a sensor on the carrier measures enclosure temperature, which the chargers heat: ~1–1.5W in the MPPT path at full sun and current, ~0.65W in the TP4056 while USB-charging. That reading isn't the pack temperature (tape a DS18B20 to the pack for that), and an ambient sensor belongs on a lead away from the board.

## Radio and Antenna
- **Antenna: use an external antenna if the board sits inside a meter pit** (or in any metal or concrete enclosure). A buried meter box lid can cost 20–30dB+ at 2.4GHz, which is more than the whole link margin of a typical home WiFi install. Run a U.FL-to-SMA pigtail to a bulkhead and mount the antenna **above the lid**, or at least in the lid (vandal-resistant pit-lid antennas exist for this). The XIAO C6 config already selects the **external U.FL antenna** (`antenna_select` ALWAYS_ON), and the XIAO S3 has U.FL only. The on-board ceramic antenna is only for an above-ground enclosure with a clear path to the access point.
- **On-board ceramic antenna:** on this carrier the XIAO's antenna end (opposite its USB-C; check the module drawing) sits over the board's middle (y ≈ −8). That spot has both GND pours, the 3V3/VBAT runs and the MPPT switching loop ~10mm away, which detunes the antenna and costs range. If the on-board antenna is used, add a copper keep-out on both layers under that end (see Open Items).
- **Radio options:** the XIAO socket and spare pins support all of these without carrier changes, except cellular.
  - **WiFi (current):** ~100–150uAh per report wake.
  - **Thread / Zigbee (802.15.4, C6):** no association or DHCP, so each report costs a fraction of a WiFi wake. Check ESPHome's support status when you build. No hardware change.
  - **LoRa:** an SX1262 module on SPI (`D8` SCK, `D9` MISO, `D10` MOSI, plus CS/BUSY/DIO1/RESET on `D3`/`D6`/`D7` from `J_GPIO`). Sub-GHz handles meter pits far better. It draws ~1uA asleep and ~120mA transmitting at +22dBm, which the 3V3 rail can supply. But don't let a TX overlap a WiFi burst near the cut-off: 350mA + 120mA ≈ 470mA raises the RT9080 dropout to ~0.25V, leaving the ESP32 at ~2.95V at the 3.30V UVLO (below its 3.0V minimum). Either serialize the radios or raise the UVLO threshold.
  - **Cellular (LTE-M / NB-IoT):** ~2A peaks at 3.4–4.2V, which can't come from the 3V3 LDO. It would need a VBAT supply header, and its own low-voltage cut-off, because it bypasses the UVLO.

## Sleep Current Budget
Battery drain at night, with no USB, XIAO in deep sleep and reed switch open (typical values):

| Block | Current |
|-------|---------|
| CN3791 BAT/CSP pins (panel side isolated by D1) | ~9 uA |
| TP4056 battery standby (VBUS absent) | ~1 uA (sleep mode; datasheet ±2uA max) |
| DW01A | ~3 uA |
| SSP61C UVLO | ~1 uA |
| RT9080 LDO | ~2 uA |
| MAX17048 (auto-hibernate) | ~4 uA |
| XIAO ESP32-C6 deep sleep (via 3V3) | ~15 uA (module dependent) |
| Battery-temperature guard (NTC divider, threshold string, MCP6547) | ~6 uA |
| **Total** | **~41 uA** (≈0.36 Ah/year, ~1.0 mAh/day) |

- With the reed switch held closed (parked magnet), the 1M pull-up adds 3.3uA. Firmware must also handle this: see [ESPHome.md](ESPHome-configs/ESPHome.md).
- The TP4056's ~1uA sleep drain needs no disconnect FET (the old IP2312 drew ~40uA and needed `Q_USB_ISO`). The XIAO's deep sleep and the CN3791 are the largest items.
- Anything on the I2C headers adds its standby current here 24/7, because the 3V3 rail stays on while the XIAO sleeps. See [I2C Peripherals](#i2c-peripherals).

## Firmware
Firmware (ESPHome configs, LP-core pulse counting, wake/report strategy, energy budget, low-battery rule, solar charger state) lives in [ESPHome-configs/ESPHome.md](ESPHome-configs/ESPHome.md). Ready-made configs: Seeed XIAO ESP32-C6 (`xiao-esp32c6.yaml`) and Adafruit QT Py ESP32-S3 (`qtpy-esp32s3.yaml`, `J_ADC_SEL` cap on ADC–D2).

## Manufacturing Rules (JLCPCB)
- 2-layer FR4, 1.6mm thickness, **65mm x 57mm** outline (was 65 x 65mm).
  - Replacing the IP2312 block with the TP4056 freed the right-middle of the board. The LDO/UVLO cluster moved there, beside the charger. The solar ADC divider moved under the MPPT cluster, and `U_FUEL`/`C_FUEL` moved up to the top of the XIAO zone. The whole terminal / MPPT / protection band then moved down 8mm.
  - Board coordinates keep their origin: `outline` in `index.tsx` spans x −32.5..32.5, y −32.5..24.5. So the origin is 4mm below the board centre, and the lower half kept its coordinates.
  - The XIAO zone and the edge headers set the width. Shrinking further would need an MPPT relayout.
- **Mounting holes:** 4 × M3 (3.2mm NPTH) at (±29, 21) and (±29, −29), 3.5mm in from each edge: a **58 × 50mm** pattern. Each has a 6.6mm-diameter keep-out on both layers (no copper, pour or parts under the screw head or standoff). To make room:
  - `J_SOLAR` moved right to x=−19.8. `D_SOLAR_REV` lies horizontal under the top-left hole.
  - The DW01A cluster (`U_PROT`, `C_PROT`, `R_PROT_VCC`) moved 2.5mm left.
  - `J_GPIO` moved up 4mm.
  - `J_PULSE` moved from the right edge to the bottom edge.
- Solid **bottom** `GND` copper pour, plus a top-side `GND` pour so top-side power-return pads tie directly into copper. Return current flows in the pours; the autorouted GND traces only tie pads in, so the `GND` net's nominal width is **0.5mm** (it was 1mm, and the router then forced 0.6–1mm GND traces through the 2mm-pitch temperature-guard passives and shorted `TH_COLD` to GND there).
- Strict DRC enforcement: zero courtyard overlaps, zero board-edge violations, <1.0mm decoupling cap distance on `U_PROT`.
- Use exact verified JLCPCB/LCSC footprints. ICs, diodes and inductors use the exact EasyEDA footprints imported with `tsci import --jlcpcb --use-exact-footprint` (in `components/parts/`). Keep `0603`/`0805` passives to JLCPCB Basic parts where possible.
- All 2.54mm male headers (`J_I2C_1`, `J_I2C_2`, `J_GPIO`, `J_PULSE`, `J_ADC_SEL`) are standard straight (vertical) headers: the screw terminals are already the tallest parts, so right-angle headers would not lower the profile. Pin labels are custom silkscreen text beside each row (`PinLabels` in `ESP32AndSensors.tsx`) rather than the built-in pinheader labels. The XIAO socket uses straight female headers.
  - Note: tscircuit core currently ignores the `<pinheader rightAngle>` prop (footprint string and BOM part stay vertical). If right-angle headers are ever wanted, pass `footprint="pinrowN_p2.54mm_nopinlabels_rightangle"` explicitly plus a right-angle LCSC part (e.g. PZ254R-11-04P `C492412`).
- `HS_NTC`'s bottom island is solder-masked bottom copper with no paste, and `HS_NTC` is not placed. It needs no bottom-side assembly.
- `B_Paste` is not empty: it holds 10 openings, 4 for the `J_USBC` shell legs and 6 for the TP4056 thermal vias (tscircuit pastes plated holes in SMT parts on both sides, and the same rule puts a 0.6mm top-paste dot on each thermal via, almost entirely inside the exposed pad's own paste area). That's harmless for a top-only order; choose a top-side stencil only, or drop `B_Paste.gbr` from the zip.
- **Vias: 0.3mm drill / 0.6mm pad** (`minViaHoleDiameter` / `minViaPadDiameter` on `<board>`). That's JLC's standard size, with no small-via surcharge. The tscircuit default (0.2/0.3mm) is JLC's minimum annular ring and costs extra (JLC: a 0.2–0.25mm drill with a pad under 0.45mm "will cost more").
  - Router hint: a 1mm bottom-layer keepout at (29.3, −8.6), beside the `J_I2C_2` 3V3 pad, keeps an autorouted `I2C_SCL` via clear of that pad. Without it the router put the via 0.04mm from the pad. A hand-routed SCL link there instead made the autorouter's fallback fail on an unrelated fixed route.
  - Router hint: a 1mm top+bottom keepout at (−16.8, −20.7), in open board beside the D3 run, keeps the autorouted VBAT tie (`C_UVLO` -> temperature guard) from putting its layer-change via there. Without it (after the TP4056 thermal vias changed the solve) that via sat 0.035mm from the D3 trace.
  - DRC enforces ≥0.10mm copper clearance (JLC's minimum), and some autorouted gaps sit at that minimum. Every layout change re-solves the whole autoroute, so re-run the build's DRC (0 errors) after any edit.
- **Check JLC's placement preview** before paying: `J_USBC`'s CPL centroid is the pad bounding-box centre (28.0, 7.9), not the footprint origin (27.6, 7.9), and its rotation is unverified by tscircuit.
- **`LED_CHG` polarity:** the cathode faces right, toward the TP4056 `CHRG` pin.
  - `pick_and_place.csv` lists it at **180° while the design has 0°. That is correct, don't change it:** JLC's library part (`C2286`, KT-0603R) has its anode on the right at 0°, and this board needs it on the left.
  - On the first order (`dc4d935`) the first board checked had it fitted backwards, although the file was right. The likely cause is the silkscreen: the generic 0603 LED footprint closes its outline around the *anode*, which reads as a cathode mark, and the `U_USB_CHG` label printed across it.
  - Fixed for the next order with `components/parts/KT_0603R.tsx` (thick bar and arrow at the cathode) and by moving the label. Silkscreen and fab notes only: copper, mask, paste, drill and placement are the same as `dc4d935`.
  - When ordering, turn on JLC's "Confirm Parts Placement" and check that the LED's cathode is on the bar side.
- **`npm run check` baseline: 0 errors, 105 warnings**, all reviewed. Only a new warning type or a jump in a count needs a look:
  - `supplier_footprint_mismatch` (53): most compare against a datasheet-derived reference and require every pad to line up to 1e-6mm, so any pitch difference trips them. The ICs, FETs and diodes use the exact EasyEDA/JLC footprints. `LED_CHG` (generic 0603 pads) and `J_PULSE` (C2905434 is a 1×2 2.54mm header) only differ in pad size.
  - `source_component_availability` (19, or 0 when jlcsearch returns stock data, which makes the total 86): jlcsearch sometimes returns `stock: null` for every part, basic parts included, and tscircuit counts unknown (or a timeout) as unavailable. Check real stock on JLC's BOM page at upload.
  - No schematic warnings: the schematic is hand-placed on two A4 sheets, "Power" (MPPT, battery, USB charger, UVLO/LDO) and "Control and sensors" (XIAO, I2C, pulse input, temp guard, telemetry). Each part carries `schX`/`schY` (+ `schOrientation` for passives); these props never touch the PCB. Setting `schX` on any part switches its whole group out of auto-layout, so a new part in a group needs a position too. An A4 drawing area is ~31 × 21.6 schematic units (9.24mm each); `schematic_element_outside_sheet` means something has outgrown it.
  - `source_no_power_pin` / `source_no_ground_pin` / `pins_underspecified` (22): connectors, FETs and the TVS, which have no supply pins. The `Q_PROT` "D11 and S2 internally connected" note is a datasheet-parse error (D and S2 are not tied; the pin map is right).
  - `source_refdes_convention` (7): J/Q/R prefixes on `<chip>` parts. `pcb_connector_not_in_accessible_orientation` (2): `J_SOLAR`/`J_BATT`, confirmed correct in 3D. `HS_NTC` has no courtyard (copper-only, unplaced). One off-45° autorouted D3 segment.
- Components on top side only (keeps single-sided assembly cost); the bottom side is reserved for the GND pour.
- **Power trace widths:** 2A paths need >= 1.0mm (1oz Cu); 3V3 needs >= 0.5mm. The tscircuit autorouter does not reliably honor width constraints, so the main power paths are **hand-routed** with `PowerTrace` (`components/parts/PowerTrace.tsx`). Waypoints are absolute board coordinates. `fromFrame` must equal the from-component's `[pcbX, pcbY, effective pcbRotation]` . If a part moves, update its `fromFrame` and waypoints.
  - Solar input (1mm): `J_SOLAR`+ (`SOLAR_IN`) -> straight down, then left along y=15.6 -> `D_SOLAR_REV` anode (horizontal, under the top-left mounting hole); its cathode drops onto the VSOLAR rail (y=13.3) -> C_SOL1/2/3 (+ pins up) -> `Q_SW` source. `C_SOL_BULK` + (1mm) -> up and right to the same rail at `Q_SW` source (sharing the x=-23.5 run with the CN3791 VCC feed); `D_SOLAR_TVS` cathode -> `C_SOL_BULK` + (0.6mm); TVS anode -> left board edge -> `C_SOL1` GND (0.5mm). A 0.3mm VSOLAR branch runs from `C_SOL_BULK` + down to y=−4.15 (below the MPPT cluster) and right, feeding the solar ADC divider `R_SOLAR_TOP` (x=−16.8) and `R_MPPT1` (x=−3.8). This keeps the autorouter from dragging VSOLAR diagonally across the board.
  - MPPT loop (1mm): `Q_SW` drain -> `D_SOLAR_BLOCK` anode; `D_SOLAR_BLOCK` cathode and `D_BUCK` cathode -> `L_BUCK` pin1 (SW); `L_BUCK` pin2 -> straight down to `R_CS`.
  - CN3791 control cluster: `U_MPPT` sits rotated 270° directly left of `R_CS` (right pin column DRV, VCC, CSP, BAT, MPPT faces it). Hand-routed: `CSP`/`BAT` Kelvin pair (0.25mm, see the sense-pair note); MPPT pin -> FB node of the `R_MPPT2`/`R_MPPT1` row underneath (`R_MPPT1` taps the 0.3mm VSOLAR feed at y=−4.15; `R_MPPT2`'s GND end is tied to `C_COM`'s GND pad); COM -> `R_COM` -> `C_COM` in a straight line (0.3mm); VG -> `C_VG` (left of the IC); GND/CHRG/DONE tied on the left pad ends. VCC (0.4mm) -> `C_VG` VSOLAR pin -> a y=5.2 run -> the VSOLAR rail beside `Q_SW` source, so the gate-drive return stays on the switch's own source rail instead of the µA ADC feed. `DRV` -> `Q_SW` gate is autorouted (~22mm, 2 vias): the CN3791 pinout puts DRV between VG and VCC, so with `C_VG` across VG–VCC the DRV line can't escape without one layer change.
  - Solar output (1mm): `R_CS` / `C_MPPT_OUT` -> VBAT bus.
  - USB-C (0.6mm): VBUS1 -> a link under the connector shell (x=27.1, outboard of the CC pads) -> VBUS2 -> straight left to the TP4056 `VCC` pin.
    - `C_USB_IN` and the snubber (`R_USB_SNUB` -> `C_USB_SNUB`, 0.5mm) tap that run. CC1/CC2 (0.25mm) escape left below it to `R_CC1`/`R_CC2`.
    - VBUS feed to the pocket left of the charger (0.25mm): from `VCC` along the package edge and left at y=4.75 to `R_LED` and `R_CE`. `R_CE` -> `CE`, `R_LED` -> `LED_CHG` -> `CHRG` are short top-layer links. `D_INH_CE` sits in the same pocket (x=5.2), beside the VBAT trunk.
    - `PROG` -> `R_PROG` passes right of the `TEMP` pad. `TEMP` and `GND` tie straight to the exposed pad.
  - TP4056 output (0.8mm): `BAT` -> left at y=9.4 (`C_USB_BAT` taps it) -> VBAT bus.
  - VBAT bus (1mm): vertical trunk at x=4 up to `J_BATT` B+. The solar output (`R_CS`) joins it at the bottom (y=−1) and the TP4056 output at y=9.4. Taps:
    - UVLO `VIN` (0.4mm) along y=−1.
    - LDO `VIN` through `C_LDO_IN` (0.5mm), along a y=3.9 run.
    - DW01A supply (0.3mm): a y=16.8 run between the charger and the protection parts, then straight up x=23.5 to `R_PROT_VCC`.
    - Fuel gauge (0.3mm): from `C_MPPT_OUT` + down x=0.14 and along y=−7.6 to `U_FUEL` `CELL`/`VDD` and `C_FUEL`. This sits in the pocket above the `J_GPIO` 3V3 run and left of the 3V3 diagonal, so no power trace crosses another. (Left to the autorouter, this feed took a ~60mm detour around the left edge.)
  - UVLO -> LDO `EN` (0.25mm, x=10.2 between the ICs); `C_UVLO` -> UVLO `VIN` (0.3mm).
  - Battery negative (1mm): `J_BATT` B- -> `Q_PROT` S1. `R_PROT_VM`'s GND end goes straight to `Q_PROT` S2 (0.3mm). `U_PROT` GND -> `Q_PROT` S1 (0.3mm) runs over the top of the FET at y=23.0 (1.35mm copper-to-edge); left to the autorouter it went 1mm wide along y=24, with its copper on the board edge.
  - 3V3 (0.5mm): `U_LDO` VOUT -> `C_LDO_OUT`, plus a top-layer run to the XIAO `3V3` pin. It goes down to y=−5.1 (above `J_ADC_SEL`), left, then diagonally under the XIAO to x=−3.5.
    - The `J_GPIO` 3V3 pin (y=−7.92) joins that run with a 0.4mm trace: a short diagonal down to y=−11.65, then straight right between the XIAO D7/D8 pins.
    - The I2C pull-up feed runs `C_LDO_OUT` -> right to x=17.5 -> down past `J_ADC_SEL` to `R_SDA`/`R_SCL`.
  - `SOLAR_ADC` (divider -> `J_ADC_SEL` centre pin) is autorouted. It has to cross the fuel-gauge feed and the 3V3 diagonal, so it changes layer.
  - Pulse input (0.3mm): `J_PULSE` pin 1 (`PULSE_LINE`, bottom edge) -> up to `D_PULSE` cathode; `C_PULSE` -> `R_METER`. The `D_PULSE` -> `C_PULSE` link is autorouted. `J_PULSE` pin 2 (GND) runs right and up x=25 to the `J_I2C_1` GND pin, so the meter return doesn't depend on an autorouted path. `C_PULSE`'s GND pin joins the same run above `R_METER` (y=−23.2); left to the autorouter, it hugged the bottom board edge.
  - Temperature guard: the comparator's two outputs and two NTC inputs each link straight across under the package (0.2mm). `CHG_INH` (comparator -> `C_INH`/`D_INH_MPPT` -> `D_INH_CE`) is autorouted; it carries only a static level. `C_INH` -> `D_INH_MPPT` cathode is a short 0.2mm link. `RT_BRD` pin 1 -> `HS_NTC` tab is a short 0.8mm link; `NTC_ONB` -> `J_NTC` pin 1 is autorouted. The autorouter and the bottom pour keep clear of the `HS_NTC` bottom island.
  - Signal-level branches of power nets (VBUS snubber, TP4056 `CE`, DW01A VCC/GND/TD, UVLO/LDO/fuel gauge taps of VBAT, CN3791 CSP/BAT sense) may be thin; they carry microamps to milliamps.
  - Decoupling-length overrides: `C_USB_IN` 15mm; `C_UVLO` 5mm (its VBAT pin sits 2.9mm from the UVLO `VIN` pin); `C_LDO_OUT` 30mm. The `C_LDO_OUT` one is a checker false positive: the cap is 3mm from VOUT.
- CN3791 sense pair (reworked): `R_CS` is beside the IC. `CSP` runs 5.5mm into the gap between the `R_CS` pads and lands on the inner edge of pin 1. `BAT` runs 4.3mm and lands on pin 2. Both run parallel 1mm apart, top layer, with no switch-node copper nearby. Both are true Kelvin taps at the resistor, so bus drop on the 1mm VBAT run to `J_BATT` doesn't enter the current sense. (Previously ~22–25mm, with `CSP` 0.2mm from the `D_BUCK` pad.) Keep the TP4056 input cap tight to `VCC`.

## Open Items / Verify Before Ordering
- ~~Screw-terminal wire openings face the board edge~~ (confirmed in the dev 3D viewer).
- ~~`J_BATT_JST` plug opening faces the board edge~~ (confirmed).
- ~~GND thermal vias in the TP4056 exposed pad~~ (done: 6 × 0.3mm in the footprint, see the TP4056 thermal note).
- `J_BATT` / `J_BATT_JST` have no reverse-polarity protection. **Accepted risk:** both are clearly marked +/− and the JST is keyed. (The solar input is protected by `D_SOLAR_REV`.)
- ~~Move `R_CS` next to the CN3791~~ (done, see the sense-pair note).
- ~~MAX17048 `ALRT` to a GPIO~~: decided against it (see Fuel gauge).
- ~~CN3791 `CHRG` to a GPIO~~: dropped (no added information; see Solar MPPT charger).
- ~~USB-C charger cost~~: IP2312 (2A buck) replaced by a TP4056 (500mA linear), and the board shrank to 65 × 57mm.
- **Bench-verify the temperature inhibit** on the first boards: with the `J_NTC` cap removed and no probe (reads "cold"), check that (1) the CN3791 delivers no charge current in sun with the `MPPT` pin at ~0.5V, (2) the TP4056 stops and `LED_CHG` goes off with `CE` at ~0.5V, and (3) both resume with a 100k resistor on `J_NTC` (25°C). Also check the trip points with a resistor box: 315k (+1.2°C) and 47.8k (42.6°C).

### Final hardware review (decide before ordering)
- ~~**Cold/hot charging.**~~ Done: always-on NTC guard (on-board thermistor by default, off-board probe optional) stops both chargers below ~+1°C and above ~43°C (see [Battery-temperature charge guard](#battery-temperature-charge-guard-u_temp)).
- **Battery fuse: advise every install to add one.** The board has none; fit an inline 3–5A fuse in the pack's B+ lead (see Connector Preferences).
- ~~**Mounting holes.**~~ Done: 4 × M3 at the corners, 58 × 50mm pattern, board size unchanged (see Manufacturing Rules).
- **Antenna keep-out.** Only needed if the XIAO's on-board antenna will be used (see Radio and Antenna).
- ~~**Off-board line protection.**~~ Decided against: TVS diodes on `PULSE_LINE` and SDA/SCL. Installs are in meter pits or basements with short indoor runs, and the pulse input already has `D_PULSE` blocking and a 100nF/100k filter.
- ~~**Bring-up aids.**~~ Test pads decided against (cost for little value; sleep current is measured in series with the pack lead). The USB charge LED is fitted (`LED_CHG`).
- **Conformal coating** for pit or damp installs: the 1M pulse pull-up and the 1M/110k solar divider are high-impedance nodes.
- **JLC extended parts.** 20 unique extended parts at ~$3 each (~$60 per order, independent of quantity): 7 ICs (CN3791, MAX17048, MCP6547, RT9080, SSP61C, DW01A, FS8205A), the on-board thermistor (every JLC 0603 NTC is extended), 4 power passives (inductor, 68mΩ sense resistor, 47µF electrolytic, 10µF/50V 1206) and 8 connectors (screw terminal, JST, USB-C, XIAO female header, 1x2/1x3/1x4/1x8 headers). The temperature guard adds the MCP6547 and the thermistor: its passives, diodes and the charge LED are basic, and the 1x3 `J_NTC` reuses the `J_ADC_SEL` header part. `R_MPPT1`/`R_MPPT2` and `C_MPPT_OUT` were moved to basic parts (−$6). Hand-soldering the through-hole connectors would save ~$25 more; decided against (not worth the time).
  - **Estimated order (5 boards, all assembled):** ~$120 before shipping: PCB ~$2, parts ~$41, extended fees $60, setup + stencil $9.50, SMT and hand-solder joints ~$6. Plus shipping and any import duty; the XIAO module is extra. Confirm in JLC's quote tool.
  - **USB-C receptacle:** JLC has **no** basic or preferred USB-C receptacle (checked: `C165948`, `C2765186`, `C456012`, `C168688`, `C393939`, `C2927039`, `C709357`, `C283540`, `C3020560` are all extended). The ~$3 is a one-off feeder-loading fee per order, not a per-board cost. To avoid it, leave `J_USBC` unpopulated and hand-solder it.
