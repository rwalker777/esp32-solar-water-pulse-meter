# ESPHome Firmware

This is the firmware for the solar water-meter carrier board. For the hardware, see [../SPEC.md](../SPEC.md).

| File | Purpose |
|---|---|
| `xiao-esp32c6.yaml` | ESPHome config for the Seeed XIAO ESP32-C6 |
| `ulp/pulse_counter.c` | C6 LP-core program that counts pulses and decides when to wake the main CPU |
| `qtpy-esp32s3.yaml` | ESPHome config for the Adafruit QT Py ESP32-S3 (see [QT Py ESP32-S3](#qt-py-esp32-s3-ulp-risc-v)) |
| `ulp_s3/pulse_counter.c` | S3 ULP RISC-V program: same rules, started by each D1 transition like the C6 |
| `ulp_helpers.h` | C6 main-CPU helpers: D1 pin setup and LP-IO wake arming, LP-RAM count recovery, boot/wake reason, sleep-time calculation |
| `ulp_riscv_helpers.h` | S3 main-CPU helpers: the same, plus enabling the ULP's pin wake, keeping the RTC IO domain on in deep sleep and ULP-crash detection |
| `secrets.yaml.example` | Copy to `secrets.yaml` (git-ignored) and fill in |

Build: `esphome run xiao-esp32c6.yaml` (or `qtpy-esp32s3.yaml`). It needs **ESPHome ≥ 2026.8.0** and the default ESP-IDF native toolchain (`esp32_ulp` does not support PlatformIO).
- 2026.7.0 adds queued OTA for sleeping devices: the Device Builder flashes the device when it next wakes.
- 2026.8.0 counts entering deep sleep as a good boot (`safe_mode: boot_is_good_on_shutdown`, default on).
  - Without it, a wake shorter than `boot_is_good_after` (15 s) counts as a failed boot. After `num_attempts` of them the device drops into safe mode, and a fresh OTA is rolled back.
  - The usage wakes here are only ~5 s, so this matters. The YAML sets `esphome: min_version: 2026.8.0`, so it won't build on an older version.
  - A firmware that crashes before reaching sleep is still counted as a failed boot, so real boot loops are still caught.

> **Status: not yet compiled or tested on hardware.** Run `esphome config` and then `esphome compile` first. See [Verify on first build](#verify-on-first-build).

## How the XIAO ESP32-C6 config works

The C6 LP core counts **every** pulse, whether the main CPU is in deep sleep or awake. The main CPU wakes only to report.

### When it reports
The LP core runs on every pin transition and also every 30 s on its own LP timer (`esp32_ulp: wakeup_period`), so time-based rules work with no pulse arriving. With *p* = unreported pulses and *age* = time since the last report:

| Rule | Wakes when | HA entity (config) | Default |
|---|---|---|---|
| **COUNT**: sustained flow | *p* ≥ **Pulses per report** and *age* ≥ **Min report interval** | Pulses per report / Min report interval | 10 / 1 min |
| **DELAY**: trickle flow | *p* ≥ 1 and *age* ≥ **Max report delay** | Max report delay | 60 min |
| **HEARTBEAT**: idle status | every **Heartbeat interval**, aligned to `heartbeat_anchor` | Heartbeat interval (select: 1, 2, 3, 4, 6, 8, 12, 24 h) / `heartbeat_anchor` | 24 h / 16:45 |

Any rule set to 0 is off. Examples on a 1 gal/pulse meter with the defaults:

| Flow | Behaviour |
|---|---|
| Sprinklers, 7 gpm (a pulse every ~8.5 s) | COUNT: a report every ~86 s while they run, a steady series for HA to derive the flow rate |
| Pool auto-fill, 0.1 gpm (a pulse every 10 min) | DELAY: one report an hour carrying ~6 gal (not every pulse, and not after 16 h) |
| A 2 gal hand wash, then nothing | DELAY: reported within the hour |
| No use all day | HEARTBEAT only: battery, solar and signal at 16:45 |

- **Usage wakes are short.** Count and delay wakes connect, publish and sleep `report_awake_time` (3 s) **after the API connects**. The total is about 1 s of boot, 2–5 s of WiFi + API, and 3 s.
  - At 7 gpm that's ~42 short wakes an hour, roughly 5 mAh/h.
  - Staying connected through the flow would cost roughly 25 mAh/h.
  - When spare solar is available (battery full, panel at Voc), it stays awake anyway (see below).
- **Heartbeat, power-on and reboot wakes** stay up for `awake_time` (30 s after the API connects). The longer window is for changing settings and for a slower sensor read.
- **A queued OTA can start on any wake** that connects, usage or heartbeat. ESPHome has no runtime switch to refuse one, and once it starts `on_begin` holds the device awake. No usage is lost:
  - the LP core keeps counting through the upload;
  - `ota: on_end` and `on_shutdown` save the total to flash just before the reboot;
  - only pulses in the ~1–2 s reboot gap could be missed.
- **Heartbeat timing:** one interval, anchored to a time of day.
  - Heartbeats land on `heartbeat_anchor` + multiples of the interval. With 24 h that's daily at 16:45; with 6 h it's 04:45, 10:45, 16:45 and 22:45.
  - The interval is a divisor of 24 h, so the slots are the same every day.
  - The next slot is recomputed from HA time at every wake, so errors don't accumulate. Within one long sleep it can still be off by several minutes: the XIAO C6 has no 32 kHz crystal, and the RC sleep clock varies with temperature.
  - If the next slot is closer than 60 min (or half the interval, if that's shorter), it's skipped. This stops a usage wake just before a slot causing a back-to-back report. A wake that lands a few minutes early through clock drift also skips to the following slot.
  - **Fallback:** until HA time has synced once after a power-on (system time is kept across deep sleep, so later wakes stay aligned even if HA is unreachable), or `heartbeat_anchor` is `""`, it's a plain interval from now. The max sleep is 24 h either way, so the device always checks in at least daily.
- The HA numbers are saved on the device and pushed to the LP core on every boot. To change them, turn on **Prevent Sleep**, wait for the next wake (or a heartbeat), change them, then turn it off.

### Meter units
All values are in the meter's own units: `pulse_increment` units per pulse, and **Sync Meter Reading** takes the reading off the meter face. No unit conversion is done.
- `meter_unit` only labels the sensor, because HA's `water` device class (and the Energy dashboard) needs a native unit: gal, L, m³ or ft³.
- HA can display it in any other unit (entity settings → unit of measurement).

### LP-core program (`ulp/pulse_counter.c`)
- **Input:** D1 = GPIO1 = `LP_GPIO1`. The carrier's isolated input idles high and drops to ~0.6V when the reed closes. A pulse is counted on each high→low transition.
- **Edge detection with level wakeups:** each run waits 2ms, reads the pin, then arms the LP-IO wakeup for the *opposite* level.
  - A parked magnet (reed held closed) costs no extra wakeups.
  - This works whether or not the ESP-IDF version supports edge-triggered LP-IO wakeup.
- **Debounce is fixed at 50 ms** (`MIN_PULSE_INTERVAL_MS`), so the input counts at most 20 pulses/s. It isn't a setting because no meter needs a different value:
  - It rejects chatter on the slow 10 ms RC edge and mains-noise spikes (the input needs a ≥20 ms hold-off).
  - It is ~2x the fastest residential meter: 0.1 L/pulse at ~60 L/min = 10 pulses/s. Coarser meters pulse far slower.
  - A 1 gal/pulse meter would need ~1,200 gpm to reach it.
  - Behaviour: a second falling edge within 50 ms of a counted pulse is ignored. Only a meter faster than 20 pulses/s would under-count.
- **No double wakes:** the main CPU sets `hp_awake` at boot and clears it just before sleeping. While it is set, the LP core records the reason in `wake_reason` but doesn't fire another wake.
- **Cost:** a few nAh per pulse (the LP core runs a few ms per transition). This is negligible next to the ~41µA board floor, at any flow rate.

### Shared variables (lambdas see them as `ulp_<name>`)
| Variable | Written by | Meaning |
|---|---|---|
| `cfg_wake_every_n`, `cfg_min_interval_s`, `cfg_max_delay_s` | main CPU | Rule thresholds |
| `magic`, `pulse_total`, `pulse_total_chk` | LP core | Count since the program was loaded, plus a validity check for recovery after a reset |
| `reported_total`, `mark_report` | main CPU | `pulse_total` at the last report; `mark_report` tells the LP core to restart its age clock |
| `wake_reason` | LP core (main CPU clears) | Bits: `0x01` count, `0x02` delay |
| `hp_awake` | both | Main CPU awake (the LP core won't fire another wake) |
| `last_level` | LP core (main CPU seeds it at load) | Last confirmed pin level |
| `ulp_runs` | LP core | Diagnostics |

### Wake → report → sleep
1. **`on_boot`:** decode the boot/wake reason. On any boot that isn't a deep-sleep wake, recover the count and load the LP program (see below). Push the thresholds to the LP core and set `hp_awake`.
2. **`connection_manager`:** wait up to `connect_timeout` (10 s) for HA, with the LED blinking.
   - **Connected:** publish everything, reset the failure count, start the awake window.
   - **Not connected:** sleep immediately. No awake window: the data is safe in LP RAM and flash and goes out on the next wake. So a failed wake costs at most ~11 s awake.
   - **Backoff:** consecutive failures are counted in LP RAM (`hp_conn_fails`). While they continue, the COUNT rule's minimum interval doubles per failure, up to **Max report delay**. During an outage a sprinkler run causes about one wake per Max report delay, not one a minute. The first successful connect restores normal behaviour.
   - **Improv BLE (WiFi re-provisioning)** is offered only when a person triggered the boot (power-on or reset button) **and** WiFi itself failed. It's never offered on sleep wakes, or when WiFi is up but HA isn't answering. To change WiFi: press reset, then use Improv within 3 minutes. If nothing happens, the device sleeps.
3. **`keep_awake_timer`:** stays awake for `report_awake_time` (3 s) on usage wakes or `awake_time` (30 s) on heartbeat/power-on wakes, counted from the API connecting. Pulses while awake are published live but don't extend the window.
   - **Prevent Sleep** holds it awake.
   - Spare solar energy (battery ≥ 4.1V with the panel floating at Voc) also keeps it awake, for up to 15 min.
4. **`go_to_sleep`:** set `reported_total` and `mark_report`, clear `wake_reason` and `hp_awake`, then deep sleep.
   - `on_shutdown` writes the total to flash first.
   - It never sleeps during an OTA: `on_begin` stops the timer, and `on_error` restarts it.

### Keeping the count: why the LP core can't write flash, and what's done instead
The LP core has no flash access. The SPI flash and its controller are in the main-CPU power domain, which is off in deep sleep. The LP core can only use LP SRAM and its LP peripherals.

So the count is protected in two layers:

| Event | LP SRAM | Result |
|---|---|---|
| Deep sleep | kept | Nothing lost (the normal case) |
| Restart button, crash, watchdog | kept (LP SRAM survives software resets) | **Nothing lost:** `on_boot` checks `magic` + `pulse_total_chk` and recovers the old `pulse_total` before reloading the program (`esp32_ulp: run_on_boot: false`). Crashes and watchdog resets skip `on_shutdown`, so this recovery is what protects them. |
| OTA update | kept, but **not trusted** | The new firmware reloads a recompiled LP program, whose variables may sit at different addresses, so the old values can't be relied on. Instead `ota: on_end` and `on_shutdown` save the total to flash right before the reboot. At most the ~1–2 s reboot gap is at risk. If the LP program is unchanged the recovery check still passes, which is harmless: it's the same total. |
| Power loss (UVLO shutdown, battery swap) | lost | Resumes from the last flash save. At most the usage since the last report is lost: under sustained flow about **Pulses per report** pulses (plus whatever arrived during the Min report interval), otherwise at most **Max report delay** worth. |

- **Flash saves:** `on_shutdown` (before every deep sleep, OTA reboot and restart), `ota: on_end`, and **Sync Meter Reading** write the absolute total and call `global_preferences->sync()`.
- So `preferences: flash_write_interval` doesn't matter here. It does work on ESP-IDF: it's part of ESPHome's core ESP32 preferences (NVS), not the Arduino framework. Without the explicit sync, though, a `restore_value` change can sit unsaved for up to the interval.
- Flash wear: one small NVS record per wake. Even with dozens of wakes a day it's negligible, and NVS spreads writes across the partition.
- Power loss only happens when the battery runs flat (the UVLO) or is removed. The low-battery warning fires well before that.

### Entities
| Entity | Notes |
|---|---|
| Total Water Usage | Meter reading in `meter_unit`. `device_class: water`, `total_increasing`, so it works with the HA Energy dashboard and `utility_meter`. |
| Sync Meter Reading | Enter the reading from the meter face. It's stored as a pulse count, so 0.1-unit meters don't drift. |
| Pulses per report / Min report interval / Max report delay / Heartbeat interval | Wake rules (config) |
| Prevent Sleep | Holds the device awake (OTA, settings). Logging switches to `prevent_log_level` while it's on. |
| Battery Voltage / Level / Charge Rate | MAX17048. Left in its automatic hibernate (~3µA), **not** `max17048.sleep_mode`, so it keeps tracking solar charge while the ESP32 sleeps. |
| Battery Low / Battery Critical | See the [low-battery rule](#low-battery-rule) |
| Solar Voltage | ADC on D0 (`solar_adc_pin`; use GPIO2 if the `J_ADC_SEL` cap is on D2). Scale factor 10.09. |
| Solar Charger State | Derived from the panel voltage. See the [solar charger state table](#solar-charger-state-from-the-adc). |
| Last Wake Reason, WiFi signal, CPU temperature, IP, BSSID, Connected | Diagnostics |

The AHT20 enclosure sensor from the previous board is included, commented out, for the I2C headers. The INA3221 is replaced by the on-board MAX17048 and solar ADC.

### Choosing the thresholds
Pulse rates at ~40 L/min (~10 gpm) peak household flow:

| Meter | Peak rate | Pulse spacing |
|---|---|---|
| 0.1 L / pulse | ~400/min | ~0.15s |
| 1 L / pulse | ~40/min | ~1.5s |
| 10 L / pulse or 1 gal / pulse | ~4–10/min | ~6–15s |
| 10 gal / pulse | ~1/min | ~60s |

- **Pulses per report** sets the report cadence during sustained flow. HA derives flow rate from the total, so its resolution is ±1 pulse per report. With 10 pulses per report, a 7 gpm flow reads as 7 ± 0.7 gpm. Use more pulses for smoother rates and fewer wakes.
- **Min report interval** stops fine meters from waking constantly. At 0.1 L/pulse a sprinkler run produces 10 pulses every ~2 s; with 1 min it reports once a minute carrying ~300 pulses. It also caps the worst case at ~60 usage wakes an hour.
- **Max report delay** bounds how stale HA can be when usage is slow. It's also the worst-case age of the data lost on a power cut (with Pulses per report bounding the amount).
- Each usage wake costs ~100–150µAh: 1 h of sprinklers ≈ 5 mAh, and an hourly trickle ≈ 3 mAh/day.

## Home Assistant setup
### Flow rate
A Derivative helper on **Total Water Usage** gives the flow rate. Settings → Helpers → Derivative: time unit *minutes*, time window ~5 min. During sustained flow the COUNT rule feeds it a report every ~1–2 min. Trickle flow arrives in DELAY-sized (hourly) steps, so read it as an hourly average.

### Leak / flood detection (in HA, not on the device)
The device only knows pulse timing. HA knows the schedule (sprinklers, pool fill), who's home, and the history, so this logic lives in HA. Useful patterns:
- **Burst / left-on:** flow rate above X for longer than Y minutes, outside the sprinkler schedule. For example > 3 gpm for 20 min with the irrigation controller off.
- **Slow leak:** water used in every hour for 24 h straight (a `utility_meter` with an hourly cycle that never reads 0). Exclude known continuous users such as the pool auto-fill: add a condition, or use a longer window.
- **Unexpected use:** any usage while away or overnight.

Example of the burst rule:
```yaml
automation:
  - alias: Water running too long
    trigger:
      - platform: numeric_state
        entity_id: sensor.water_flow_rate        # the Derivative helper
        above: 3
        for: "00:20:00"
    condition:
      - condition: state
        entity_id: switch.irrigation             # your sprinkler controller
        state: "off"
    action:
      - service: notify.notify
        data:
          message: "Water has been running above 3 gpm for 20 minutes."
```
HA only sees what the device reports, so detection latency is the report cadence: ~1–2 min during sustained flow, up to **Max report delay** for slow flow.

### Other
- `utility_meter` on Total Water Usage for daily/monthly usage.
- OTA: queue the update in the Device Builder (2026.7.0+). It's delivered at the next wake that connects (any report). Or turn on **Prevent Sleep** first.

## Low-battery rule
The hardware UVLO cuts 3V3 at VBAT 3.30V (~2–3% SOC). The MAX17048 `ALRT` pin is not used (see SPEC.md, Fuel gauge).
- **Battery low:** `SOC` < 15% **or** resting `VCELL` < 3.55V. That leaves ~10% of pack capacity (over 1Ah on a 4P pack, weeks of runtime) above the UVLO, so the warning always goes out.
- **Battery critical:** `VCELL` < 3.40V.
- After a UVLO shutdown the board restarts on its own at ~3.47V once solar recovers (a power-on boot, so the total resumes from the last flash save).
- Keep the ESP32 brown-out detector at its default (~2.7V) so it doesn't trip before the UVLO. Near the cut-off the 3V3 rail sags to ~3.0–3.1V; see SPEC.md, Hardware UVLO.

## Solar charger state from the ADC
The CN3791 holds the panel at its ~17.3V MPPT setpoint while charging. When it stops drawing current, the panel floats to Voc (~19–21V). This makes the CN3791 `CHRG` pin unnecessary.

| Solar ADC reads | State |
|---|---|
| < 1V | dark |
| < 16.5V | too dim to charge (the CN3791 stops when it can't hold the setpoint) |
| 16.5–18.3V | charging (MPPT) |
| > 18.3V and VBAT ≥ 4.1V | full (idle) |
| > 18.3V and VBAT < 4.1V | not charging: check the charger (e.g. a failed FET, inductor, diode or sense resistor) |

Calibrate the band edges against a real panel and the ADC tolerance.

The always-on battery-temperature guard (SPEC.md) also produces "> 18.3V and VBAT < 4.1V" whenever the pack is outside ~1–43°C. If a pack DS18B20 is fitted (below), check its temperature before flagging a charger fault.

## Pack temperature (optional)
The hardware NTC guard stops charging on its own and isn't wired to the ESP32 (SPEC.md explains why). For pack-temperature telemetry, tape a **DS18B20** to the pack and wire it to `J_GPIO`: data on **D3** (C6 `GPIO21`), plus 3V3 and GND, with a 4.7k pull-up from data to 3V3 (many probe cables have one built in).
- It's digital 1-Wire, so it needs no ADC pin. It draws ~1uA asleep and ~1.5mA for 750ms per reading, which is negligible once per report wake.
- A commented block in `xiao-esp32c6.yaml` (after the AHT block) sets it up. Read it on each report wake, like the AHT sensor.

## Solar voltage logging while the main CPU sleeps
- **C6:** the LP core can't use the SAR ADC (its LP peripherals are LP IO, LP I2C, LP UART and the LP timer). The carrier's I2C (D4/D5) isn't on the C6's fixed LP-I2C pins either. So the C6 samples the solar ADC and the MAX17048 only on its report wakes.
- **S2/S3:** the ULP RISC-V can read the SAR ADC (shared with the main CPU), so solar voltage can be logged entirely in the ULP.
- Optional for finer history: a short timer wake with no WiFi (~3–5µAh) every 5–15 min reads the solar ADC plus the MAX17048 (`VCELL`, `SOC`, `CRATE`), buffers the samples in RTC memory and uploads them with the next report. 96 samples/day ≈ 0.4 mAh/day. This is not implemented in the C6 config.

## Energy reference
Estimates for the XIAO ESP32-C6; measure on the real board.

| Event | Approx. cost |
|---|---|
| Board deep-sleep floor (~41µA, incl. the ~6µA battery-temperature guard) | ~1.0 mAh/day |
| Wake, count, back to sleep, **no WiFi** (~0.5s at ~25mA) | ~3–5 µAh |
| Staying awake, no WiFi (~20mA) | ~330 µAh/min |
| WiFi connect + publish (~3–6s at ~80–100mA) | ~100–150 µAh |
| LP-core pulse count (C6) | a few nAh per pulse |

Typical day: a heartbeat plus ~10 usage wakes ≈ 11 × ~125µAh ≈ 1.4 mAh/day, plus ~5 mAh per hour of sprinkler-type flow and the ~1.0 mAh/day floor. The LP core's 30 s timer runs add only µAh/day.

## Other boards
### QT Py ESP32-S3 (ULP RISC-V)
`qtpy-esp32s3.yaml` behaves exactly like the C6 config: same rules, HA entities, recovery, connection manager and heartbeat. The differences:

| | XIAO ESP32-C6 | QT Py ESP32-S3 |
|---|---|---|
| Coprocessor | LP core, woken by each D1 transition + 30 s LP timer | ULP RISC-V, started by each D1 transition + 30 s ULP timer |
| D1 (pulse) | GPIO1 = `LP_GPIO1` | GPIO17 = `RTC_GPIO17` |
| Solar ADC | D0 = GPIO0 (default cap position) | **D2 = GPIO9: move the `J_ADC_SEL` cap to ADC–D2.** D0 is GPIO18, ADC2, which doesn't work with WiFi on |
| I2C (D4 / D5) | GPIO22 / GPIO23 | GPIO7 / GPIO6 |
| Status LED | GPIO15 LED | NeoPixel on GPIO39, powered by GPIO38 (off in deep sleep). Blue = pulse, yellow = connecting, cyan = Improv BLE, magenta = OTA |
| Antenna | RF switch (GPIO3 / GPIO14) | none |
| Time base | LP timer | RTC timer, at the calibrated RTC slow-clock rate (`cfg_slow_clk_hz`) |

- **Pin wake, set up by hand:** the S2/S3 ULP RISC-V can be started by an RTC IO pin (`RTC_CNTL_ULP_CP_GPIO_WAKEUP_ENA`), but ESPHome's `esp32_ulp` only sets up the ULP timer on S2/S3. So after `load_and_run()`, `on_boot` calls `ulp_pin_wake_start()`, which arms D1 and sets that bit next to the timer's. The timer (`wakeup_period: 30s`) keeps running alongside, for the time-based rules.
- **Level wake, edge counting:** the RTC IO wake is level-only (low or high, not an edge). The program uses the same trick as the C6: each run waits 2 ms, reads D1, arms the wake for the *opposite* level (in `RTC_GPIO_PIN17_REG`: ESP-IDF has no ULP-side helper for it) and clears the latched wake with `ulp_riscv_gpio_wakeup_clear()`. A parked magnet causes no repeated runs. If an arming is ever lost, the next 30 s timer run restores it.
- **Debounce and rate:** the same 50 ms minimum between pulses as the C6, so 20 pulses/s max.
- **Cost:** a few nAh per pulse, as on the C6. This replaces the earlier 20 ms polling design, which was estimated at +10–20 µA (≈0.25–0.5 mAh/day).
- **Time base:** the RTC timer (48-bit, keeps counting in deep sleep). The main CPU pushes the calibrated slow-clock rate to `cfg_slow_clk_hz` on every boot. The QT Py has no 32 kHz crystal, so it's the ~136 kHz RC oscillator, which drifts a few % with temperature: Min report interval / Max report delay are approximate, as on the C6.
- **RTC IO in deep sleep:** `keep_rtc_periph_on()` keeps the RTC peripheral domain powered, so the ULP can still read D1. It's called on every boot because the setting doesn't survive a wake.
- **ULP crash:** if the ULP program traps, the main CPU wakes with `ESP_SLEEP_WAKEUP_COCPU_TRAP_TRIG` (Last Wake Reason `ULP Crash`), recovers the count from RTC slow memory and reloads the program, the same as after a reset.
- **Toolchain:** the first build downloads the ULP RISC-V compiler (~290 MB).
- Board: `adafruit_qtpy_esp32s3_nopsram` (8 MB flash, no PSRAM). For the 4 MB + 2 MB PSRAM version use `adafruit_qtpy_esp32s3_n4r2`.
- **QT Py ESP32-S2:** same approach. Copy `qtpy-esp32s3.yaml`, set the S2 board, variant and pins from the SPEC.md board table, and change `PULSE_PIN` in `ulp_s3/pulse_counter.c` and `PULSE_GPIO` in `ulp_riscv_helpers.h`. The pin-wake and RTC-timer register names were checked against the S3 headers only: confirm they compile for the S2 (its RC slow clock is ~90 kHz; `cfg_slow_clk_hz` is calibrated either way).

### C3 and original ESP32 (no supported coprocessor): wake per pulse
- **Rule 1: never connect WiFi on a pulse wake.** WiFi costs ~30x a pulse wake. Report on a timer wake (e.g. every 15–60 min), or after flow stops.
- **Rule 2: stay awake only while pulses come faster than you can boot.** A wake costs about the same as ~0.5s of staying awake, and pulses arriving during the ~0.5s boot are missed. So after each pulse, stay awake with the hardware counter (PCNT) running for a short idle window (~3–5s). Go back to deep sleep once no pulse arrives within it.
  - Slow use (one pulse every few minutes): every pulse is a ~0.5s wake, ~4µAh each. 100 pulses/day ≈ 0.4 mAh/day. Nothing is missed.
  - Medium (a pulse every 6–15s): still separate wakes. Each costs less than staying awake through the gap.
  - Fast (several pulses per second, 0.1 L/pulse): stays awake for the whole flow and PCNT counts every pulse. At most the ~0.5s boot window at flow start is lost, i.e. a few 0.1 L pulses per flow event.
  - Count the wake pulse itself from the wake cause, because PCNT isn't running during deep sleep.
- **Parked magnet (reed held closed):** wake is level-triggered.
  - Before sleeping, read D1. If it's low, arm the wake for high (release) and don't count the release wake; then re-arm for low.
  - ESPHome's `wakeup_pin_mode: INVERT_WAKEUP` does this arming.
  - The 100k/1M pull-ups limit the parked current to ~36µA.
- **Persist the total** across deep sleep: RTC memory (`RTC_DATA_ATTR`, via a small custom include), or ESPHome `globals` with `restore_value` (flash/NVS, written before each sleep).

## Verify on first build
- [ ] `esphome config` / `esphome compile` pass. Specifically check that:
  - the `ulp_*` symbols resolve in lambdas;
  - `id(pulse_ulp).load_and_run()` works with `run_on_boot: false`;
  - `ulp_lp_core_gpio_wakeup_enable()` accepts `GPIO_INTR_LOW_LEVEL` / `GPIO_INTR_HIGH_LEVEL` in ESPHome's ESP-IDF version.
- [ ] Wake reasons show:
  - `Pulse Count` after N pulses (not sooner than Min report interval);
  - `Pending Usage` within Max report delay of a single pulse;
  - `Heartbeat` at the anchor-aligned slots.

  Pulses keep counting while the device is awake.
- [ ] The LP timer (`wakeup_period: 30s`) runs alongside the `lp_io` wakeup: `ulp_runs` increases ~2/min with no pulses.
- [ ] Press **Restart** (or do an OTA) after a few pulses. The log should show `Recovered N pulses from LP RAM` and the total should be unchanged. After a power cycle it should show `LP RAM not valid` and resume from flash.
- [ ] A parked magnet (reed held closed) causes no repeated wakes. Check that `ulp_runs` increases by about 2 per pulse.
- [ ] The `deep_sleep` component leaves the ULP wake source enabled (it's enabled by `esp32_ulp`, `wakeup_from_sleep: true`).
- [ ] RF switch: GPIO3 low powers it, and GPIO14 selects the antenna (ON = external, as in the previous config).
- [ ] Do 15+ short usage wakes in a row (tap 10 pulses, wait a minute, repeat). The device must **not** enter safe mode, and the Last Wake Reason should never show safe mode.
- [ ] Connection failures:
  - With HA stopped, a usage wake sleeps ~10 s after boot and the log counts the failures. During a long flow, wakes space out (backoff).
  - With the access point off, pressing reset opens Improv BLE for 3 min; a sleep wake doesn't.
- [ ] OTA during a long flow: the total after the update equals the total before plus the pulses during the upload.
- [ ] Measure the deep-sleep current (target: ~41µA board total, including the ~6µA temperature guard).
- [ ] **QT Py S3 only:**
  - `esphome compile` builds `ulp_s3/pulse_counter.c` (`ulp_riscv_gpio_get_level`, `ulp_riscv_gpio_wakeup_clear`, `ulp_riscv_delay_us`, the `RTC_GPIO_PIN0_*` and `RTC_CNTL_TIME*` registers) and `ulp_riscv_helpers.h` (`esp_clk_slowclk_cal_get`);
  - with no pulses, `ulp_runs` increases ~2/min (30 s timer) while asleep and awake. If it doesn't increase at all, the timer and pin wake don't work together: report it;
  - each pulse adds ~2 to `ulp_runs` (close + open), also in deep sleep. A parked magnet adds no runs;
  - `ulp_cfg_slow_clk_hz` reads ~136000, and a single pulse reports as `Pending Usage` close to Max report delay later;
  - every pulse is counted at the meter's fastest flow (no misses, no doubles);
  - the RTC domain stays on in deep sleep (pulses are counted while asleep);
  - the NeoPixel is dark and GPIO38 off during deep sleep;
  - deep-sleep current matches the C6 (no polling cost);
  - Restart after a few pulses shows `Recovered N pulses from ULP RAM`.
