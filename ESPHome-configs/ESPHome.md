# ESPHome Firmware

This is the firmware for the solar water-meter carrier board. For the hardware, see [../SPEC.md](../SPEC.md).

| File | Purpose |
|---|---|
| `xiao-esp32c6.yaml` | ESPHome config for the Seeed XIAO ESP32-C6 |
| `xiao-esp32c6-thread.yaml` | Alternative C6 config: always connected over Thread as a sleepy end device with light sleep, no deep sleep (see [XIAO ESP32-C6 over Thread](#xiao-esp32-c6-over-thread)) |
| `pulse-test.yaml` | Temporary add-on for the Thread config: counts pulses without the LP core or light sleep, to find a fault (see [Pulse input test](#pulse-input-test)) |
| `ulp/pulse_counter.c` | C6 LP-core program that counts pulses and decides when to wake the main CPU |
| `qtpy-esp32s3.yaml` | ESPHome config for the Adafruit QT Py ESP32-S3 (see [QT Py ESP32-S3](#qt-py-esp32-s3-ulp-risc-v)) |
| `ulp_s3/pulse_counter.c` | S3 ULP RISC-V program: same rules, started by each D1 transition like the C6 |
| `ulp_helpers.h` | C6 main-CPU helpers: D1 pin setup and LP-IO wake arming, LP-RAM count recovery, boot/wake reason, sleep-time calculation |
| `ulp_riscv_helpers.h` | S3 main-CPU helpers: the same, plus enabling the ULP's pin wake, keeping the RTC IO domain on in deep sleep and ULP-crash detection |
| `secrets.yaml.example` | Copy to `secrets.yaml` (git-ignored) and fill in |

Build: `esphome run xiao-esp32c6.yaml` (or `qtpy-esp32s3.yaml`), or pull a config in from a local YAML (see [Use a config straight from GitHub](#use-a-config-straight-from-github)). It needs **ESPHome ≥ 2026.12.0** and the default ESP-IDF native toolchain (`esp32_ulp` does not support PlatformIO). The YAML sets `esphome: min_version: 2026.12.0`, so it won't build on an older version.
- 2026.7.0 adds queued OTA for sleeping devices: the Device Builder flashes the device when it next wakes.
- 2026.8.0 counts entering deep sleep as a good boot (`safe_mode: boot_is_good_on_shutdown`, default on).
  - Without it, a wake shorter than `boot_is_good_after` (15 s) counts as a failed boot. After `num_attempts` of them the device drops into safe mode, and a fresh OTA is rolled back.
  - The usage wakes here are only ~5 s, so this matters.
  - A firmware that crashes before reaching sleep is still counted as a failed boot, so real boot loops are still caught.
- 2026.11.0 adds automatic light sleep (`power_management`), used while awake (see [Light sleep while awake](#light-sleep-while-awake)). The configs are validated against 2026.12.1.

> **Status: not yet compiled or tested on hardware.** Run `esphome config` and then `esphome compile` first. See [Verify on first build](#verify-on-first-build).

## Use a config straight from GitHub
You don't need a copy of this repo to build. A short local YAML can pull a config in as a [remote package](https://esphome.io/components/packages/). ESPHome downloads the whole repo, so it finds `ulp_helpers.h` and the `ulp/` sources by itself.

Save this in your ESPHome config folder, e.g. as `watermeter1.yaml`:

```yaml
substitutions:
  name: watermeter1
  friendly_name: WaterMeter1
  # Meter
  pulse_increment: "1"      # meter units per pulse
  decimals: "0"
  meter_unit: gal

packages:
  water_meter:
    url: https://github.com/rwalker777/esp32-solar-water-pulse-meter
    ref: main
    files:
      - ESPHome-configs/xiao-esp32c6-thread.yaml
    refresh: 1d             # how often to check GitHub for changes
```

| Board / radio | `files:` entry | Needed in your local `secrets.yaml` |
|---|---|---|
| XIAO ESP32-C6, Thread | `ESPHome-configs/xiao-esp32c6-thread.yaml` | `api_encryption`, `thread_tlv` (see [Provisioning](#provisioning-thread-credentials)) |
| XIAO ESP32-C6, WiFi | `ESPHome-configs/xiao-esp32c6.yaml` | `api_encryption`, `wifi_ssid`, `wifi_password` |
| QT Py ESP32-S3, WiFi | `ESPHome-configs/qtpy-esp32s3.yaml` | `api_encryption`, `wifi_ssid`, `wifi_password` |

- **Settings:** your local `substitutions:` override the ones at the top of the GitHub file. Add only the ones you want to change.
- **Updates:** ESPHome picks up changes to `main` the next time you build, at most once per `refresh`. Use `refresh: 0s` to check on every build. For a deployed meter, set `ref:` to a tag or commit so a later change can't alter its firmware.

### Optional: add an external I2C sensor
For a sensor on `J_I2C_1` / `J_I2C_2`, add this below the `packages:` block in the same local file. The example is an AHT20 / AHT30 temperature and humidity sensor:

```yaml
sensor:
  - platform: aht10
    variant: AHT20
    i2c_id: bus_a             # the carrier's I2C bus, already set up by the package
    id: enclosure_sensor
    update_interval: never    # read only with each full report (below)
    temperature:
      name: "Enclosure Temperature"
      entity_category: diagnostic
    humidity:
      name: "Enclosure Humidity"
      entity_category: diagnostic

script:
  - id: !extend publish_all   # add the sensor to the package's report
    then:
      - component.update: enclosure_sensor
```

- **How it merges:** the `sensor:` entry is added to the package's own sensors, and `!extend` adds the reading to the end of `publish_all`. Don't add another `i2c:` block.
- **When it reads:** each time HA connects, then every 15 min (Thread build, `telemetry_interval`) or every minute while the device stays connected (WiFi builds). Keep `update_interval: never`: a timer would wake the Thread build from light sleep, and the WiFi builds are normally asleep between reports.
- **Other sensors:** replace the `sensor:` entry with the platform for your sensor, and keep `i2c_id`, `id` and `update_interval: never`. For an SHT40 / SHT45, use `platform: sht4x` and remove `variant:`. Any address except 0x36 (the on-board MAX17048) is free.
- **Slow sensors:** a WiFi usage wake stays up only about 3 s after HA connects (`report_awake_time`), so a reading must finish within that time.
- **Hardware:** use 3.3 V modules only, and remove the module's power LED: it would draw far more than the rest of the board asleep. Pin order and sensor comparison: [SPEC.md, "I2C Peripherals"](../SPEC.md#i2c-peripherals).

## How the XIAO ESP32-C6 config works

The C6 LP core counts **every** pulse, whether the main CPU is in deep sleep or awake. The main CPU wakes only to report.

### When it reports
The LP core runs on every pin transition and also every 30 s on its own LP timer (`esp32_ulp: wakeup_period`), so time-based rules work with no pulse arriving. What wakes the main CPU depends on the **power mode**, which follows the battery (see [Power modes](#power-modes)):

| Power mode | Usage wakes | After connecting |
|---|---|---|
| **Normal** | on every pulse | Stays connected, publishing each pulse live, until no pulse has arrived for `next_pulse_wait` (3 min) |
| **Battery Saver (15 min)** | unreported usage, at most every 15 min | Reports and sleeps (`report_awake_time`, 3 s) |
| **Battery Saver (1 h)** | unreported usage, at most every hour | Reports and sleeps |
| **Heartbeat Only** | none: usage goes out with the heartbeat | |

- **Heartbeat, in every mode:** every **Heartbeat interval**, aligned to `heartbeat_anchor` (default daily at 16:45). It reports battery, solar, signal and any unreported usage.
- **In Normal mode, HA gets usage at the right time.** ESPHome sends states with no timestamp, so HA records each value when it arrives. Every pulse arrives within ~5 s (boot and connect, for the first pulse of a flow) or ~1 s (while connected), so HA's history and the Energy dashboard put usage in the right minute.
- **Battery-saver batching counts from the last report.** A pulse wakes the device at once if the last report (usage or heartbeat) is at least the batch period old. Otherwise it waits until it is. So after a quiet spell the first pulse is still reported in ~5 s, usage wakes come at most once per period, and the rest of the usage arrives in lumps up to a period late.

Examples on a 1 gal/pulse meter (estimates, with light sleep while connected at ~2–4 mA; not yet measured on the board):

| Use | Normal | Battery Saver (15 min) |
|---|---|---|
| Hand wash or flush (2 pulses 30 s apart) | live · ~0.25–0.35 mAh (one connection) | 1st in ~5 s, 2nd ≤15 min · ~0.25 mAh |
| Shower, 10 min at 2 gpm (a pulse every 30 s) | live · ~0.5–1 mAh (one connection) | ≤15 min late · ~0.25 mAh |
| Sprinklers, 1 h at 7 gpm (a pulse every 8.5 s) | live · ~2–4 mAh (one connection) | ≤15 min late · ~0.6 mAh |
| Pool auto-fill, 8 h at 0.1 gpm (a pulse every 10 min) | ~5 s · ~11–16 mAh (a wake per pulse) | ≤15 min late · ~4 mAh |
| No use all day | heartbeat only · ~1.1 mAh/day including the board floor | the same |

- **Typical day in Normal mode** (10 flushes, 2 showers, 1 h of sprinklers): ~6–10 mAh (~40 mAh without light sleep). A 4P pack (~10 Ah) would last years of that with no sun at all.
- **The worst case is a fast leak that never stops**, e.g. a running toilet on a 0.1 L/pulse meter (a pulse every 12 s). It keeps the device connected: ~50–100 mAh/day (~600 without light sleep), so it would take ~3 months without sun to reach Battery Saver at 10%. HA's [leak alerts](#leak--flood-detection-in-ha-not-on-the-device) should catch it long before.
- **Heartbeat, power-on and reboot wakes** stay up for `awake_time` (30 s after the API connects), for changing settings and a slower sensor read. Pulses during that window are published live, and in Normal mode they start the next-pulse wait too.
- **Spare solar** (battery full, panel at Voc) keeps it awake anyway, for up to 15 min (see below).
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
- **Heartbeat interval** is saved on the device. To change it, turn on **Prevent Sleep**, wait for the next wake (or a heartbeat), change it, then turn Prevent Sleep off.

### Power modes
The mode is worked out from the MAX17048 reading on every wake (just before sleeping, even when HA was unreachable) and every minute while awake. The **Power Mode** entity shows it in HA, and the log notes every change. The thresholds are in `next_power_mode()` in the helpers header.

| Mode | Enters at | Leaves at | Usage reports |
|---|---|---|---|
| Normal | | | every pulse, live |
| Battery Saver (15 min) | SOC < 10% | SOC ≥ 13% | batched, ≤15 min late |
| Battery Saver (1 h) | SOC < 5% **or** VCELL < 3.50 V | SOC ≥ 8% **and** VCELL ≥ 3.55 V | batched, ≤1 h late |
| Heartbeat Only | VCELL < 3.40 V | VCELL ≥ 3.50 V | with the heartbeat only |

- **Hysteresis:** each mode is left only above a higher threshold than the one that started it, so it doesn't flip on every wake. The bands overlap, so every SOC has one mode for each direction:

  | SOC | Battery falling | Battery recovering |
  |---|---|---|
  | ≥ 13% | Normal | Normal |
  | 10–13% | Normal | 15 min |
  | 8–10% | 15 min | 15 min |
  | 5–8% | 15 min | 1 h |
  | < 5% | 1 h | 1 h |

- **Why voltage for the lower modes:** the UVLO cuts the board at VCELL 3.30 V (~2–3% SOC), and the fuel gauge's SOC is least accurate near empty. The 1 h mode also needs VCELL ≥ 3.55 V to leave, so a mode started on voltage doesn't end on the next wake just because SOC still reads above 8%.
- **Heartbeat Only starts ~0.1 V above the cut-off,** with ~250 mAh left. At ~1.1 mAh/day that's months of daily check-ins.
- **While charging,** the cell voltage reads high, so the voltage exits are passed as soon as charging starts: Heartbeat Only steps up to the 1 h mode. The SOC exits still need real charge.
- **To be warned before the first saver mode starts,** set an HA alert on **Battery Level** below 15% (see the [low-battery rule](#low-battery-rule)).
- The mode is kept in flash (`restore_value`), so after a UVLO shutdown the board comes back in the mode it left.

### Next-pulse wait
In Normal mode, after each pulse the device stays connected for `next_pulse_wait` (3 min) in case another pulse follows. It isn't a meter setting, and it doesn't affect accuracy: each pulse reaches HA within ~5 s either way. It only decides between staying connected and waking again, so it's set at the break-even between the two:
- one wake (boot, WiFi, API, report) costs ~125 µAh;
- staying connected costs ~0.5–1.1 µAh/s (~2–4 mA) with [light sleep](#light-sleep-while-awake), or ~7 µAh/s (~25 mA) without it;
- so one wake costs about the same as ~2–4 min connected with light sleep (~20 s without).

Waiting exactly the break-even time after each pulse never costs more than ~2x the best possible choice for any pulse pattern, whatever the meter:

| Meter | Pulse spacing at ~10 gpm peak flow | In Normal mode a flow is... |
|---|---|---|
| 0.1 L / pulse | ~0.15 s | one connection |
| 1 L / pulse | ~1.5 s | one connection |
| 10 L / pulse or 1 gal / pulse | ~6–15 s | one connection |
| 10 gal / pulse | ~60 s | one connection; slow flows (pulses > 3 min apart) are a wake per pulse |

Once the board's currents are measured, set `next_pulse_wait` = (µAh per wake) / (µAh per second connected). A longer wait means fewer reconnects (HA's **Connected** flips less often) but costs more on slow flows. **If light sleep isn't engaging** (connected current in the tens of mA), set it back to `"20000"`: at 25 mA a 3 min wait costs ~10x a wake.

### Light sleep while awake
While awake, the chip goes into automatic light sleep whenever nothing is runnable (`power_management: esp32_power_management`, `enable_light_sleep: true`). WiFi stays associated in power-save mode, so the HA API connection stays open and pulses still go out within ~1 s. It cuts the connected-and-idle current from ~25 mA to an estimated ~2–4 mA. Espressif measures 0.92 mA for a bare C6 app at DTIM 1; ESPHome's loop, lwIP and the API add to that. It doesn't change the connect itself (~3–6 s at ~80–100 mA), so it pays off only while staying connected: long flows, `next_pulse_wait`, heartbeat windows, Prevent Sleep and spare solar.

What the configs do for it:
- **BLE is off by default** (`esp32_ble: enable_on_boot: false`). `connection_manager` turns it on (`ble.enable`) only when it offers Improv (power-on or reset with WiFi down). A running BLE controller costs power, and unless BLE sleep is configured it holds a power-management lock that blocks light sleep.
- **`loop_interval` rises to 1 s once HA connects** (`App.set_loop_interval(1000)` in `api: on_client_connected`) and drops back to 16 ms on disconnect. Component loops then run once a second, so the chip can sleep between them; timers and delays (the 200 ms pulse check, LED blinks) still fire on time. It stays at 16 ms while connecting so WiFi and the API connect at full speed.
- **C6 only: the RF switch and LED pins use `hold_state: true`.** The C6 powers peripherals down in light sleep (`power_down_peripherals`, on by default there), and without a hold an output can lose its level, which here would drop the antenna. A GPIO hold also lasts through deep sleep, so `on_shutdown` releases all three holds last (`gpio_hold_dis`), and deep sleep leaves the pins exactly as it did before. The S3 doesn't power peripherals down in light sleep and has no RF switch.
- **Light sleep is blocked while USB is connected to a host** (`CONFIG_USJ_NO_AUTO_LS_ON_CONNECTION`). Measure on battery.

> **The ESPHome docs warn against combining `enable_light_sleep` with the `deep_sleep` component:** "Nothing validates the combination, and it has not been tested." At the ESP-IDF level nothing conflicts: `esp_deep_sleep_start()` works with power management on, ESPHome's `deep_sleep` sets its timer wake only as it enters deep sleep, and the ULP wake source that `esp32_ulp` enables can also end a light sleep, but the LP core never fires it while `hp_awake` is set. The warning means nobody has tested the two components together, so this config does that test: see [Verify on first build](#verify-on-first-build). If it misbehaves, remove the `power_management` block and set `next_pulse_wait` back to `"20000"`. Nothing else depends on light sleep.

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
| `cfg_wake_every_n`, `cfg_min_interval_s`, `cfg_max_delay_s` | main CPU (before every sleep, from the power mode) | Rule thresholds. COUNT: *p* ≥ `cfg_wake_every_n` and *age* ≥ `cfg_min_interval_s`; DELAY: *p* ≥ 1 and *age* ≥ `cfg_max_delay_s` (*p* = unreported pulses, *age* = time since the last report, 0 = off). Normal = COUNT 1 / 0; saver = DELAY 15 or 60 min; Heartbeat Only = both off |
| `magic`, `pulse_total`, `pulse_total_chk` | LP core | Count since the program was loaded, plus a validity check for recovery after a reset |
| `reported_total`, `mark_report` | main CPU | `pulse_total` at the last report; `mark_report` tells the LP core to restart its age clock |
| `wake_reason` | LP core (main CPU clears) | Bits: `0x01` count (`Usage`), `0x02` delay (`Batched Usage`) |
| `hp_awake` | both | Main CPU awake (the LP core won't fire another wake) |
| `last_level` | LP core (main CPU seeds it at load) | Last confirmed pin level |
| `ulp_runs` | LP core | Diagnostics |

### Wake → report → sleep
1. **`on_boot`:** decode the boot/wake reason. On any boot that isn't a deep-sleep wake, recover the count and load the LP program (see below). Set `hp_awake`. The wake rules are set at sleep, from the power mode.
2. **`connection_manager`:** wait up to `connect_timeout` (10 s) for HA, with the LED blinking.
   - **Connected:** publish everything, reset the failure count, start the awake window.
   - **Not connected:** sleep immediately. No awake window: the data is safe in LP RAM and flash and goes out on the next wake. So a failed wake costs at most ~11 s awake.
   - **Backoff:** consecutive failures are counted in LP RAM (`hp_conn_fails`). While they continue, usage wakes space out: 1, 2, 4, 8, then 16 min after the last attempt (`backoff_s`). During an outage a sprinkler run causes one wake every 16 min, not one per pulse, and HA gets the usage within ~16 min of coming back. In Battery Saver (15 min) the batch period becomes 16 min; the 1 h mode is unchanged. The first successful connect restores normal behaviour.
   - **Improv BLE (WiFi re-provisioning)** is offered only when a person triggered the boot (power-on or reset button) **and** WiFi itself failed. It's never offered on sleep wakes, or when WiFi is up but HA isn't answering. To change WiFi: press reset, then use Improv within 3 minutes. If nothing happens, the device sleeps.
3. **`keep_awake_timer`:** stays awake for `report_awake_time` (3 s) on usage wakes or `awake_time` (30 s) on heartbeat/power-on wakes, counted from the API connecting. Pulses while awake are published live.
   - **Normal mode:** then stays connected until no pulse has arrived for `next_pulse_wait`. It ends early if HA disconnects or a battery-saver mode starts.
   - **Prevent Sleep** holds it awake.
   - Spare solar energy (battery ≥ 4.1V with the panel floating at Voc) also keeps it awake, for up to 15 min.
   - While awake longer than a minute, battery, solar and signal are re-read every minute (the power mode follows) and the total is saved to flash.
4. **`go_to_sleep`:** read the fuel gauge, update the power mode and set its wake rules in the LP core. Set `reported_total` and `mark_report`, clear `wake_reason` and `hp_awake`, then deep sleep.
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
| Power loss (UVLO shutdown, battery swap) | lost | Resumes from the last flash save (every sleep, and every minute while awake). Lost: the usage since the last save, plus any usage while the board is off. The UVLO only cuts in after the device has been in **Heartbeat Only** mode, so there that's the usage since the last heartbeat. |

- **Flash saves:** `on_shutdown` (before every deep sleep, OTA reboot and restart), every minute while awake (if the total changed), `ota: on_end`, and **Sync Meter Reading** write the absolute total and call `global_preferences->sync()`.
- So `preferences: flash_write_interval` doesn't matter here. It does work on ESP-IDF: it's part of ESPHome's core ESP32 preferences (NVS), not the Arduino framework. Without the explicit sync, though, a `restore_value` change can sit unsaved for up to the interval.
- Flash wear: one small NVS record per wake, and one a minute during long flows. Even a few thousand a day is negligible: NVS spreads writes across the partition.
- Power loss only happens when the battery runs flat (the UVLO) or is removed. **Battery Level** and **Power Mode** show it coming well before that.

### Entities
| Entity | Notes |
|---|---|
| Total Water Usage | Meter reading in `meter_unit`. `device_class: water`, `total_increasing`, so it works with the HA Energy dashboard and `utility_meter`. |
| Sync Meter Reading | Enter the reading from the meter face. It's stored as a pulse count, so 0.1-unit meters don't drift. |
| Heartbeat interval (WiFi builds only) | Heartbeat (config; select 1, 2, 3, 4, 6, 8, 12 or 24 h) |
| Prevent Sleep | Holds the device awake (OTA, settings). Logging switches to `prevent_log_level` while it's on. |
| Power Mode | Normal / Battery Saver (15 min) / Battery Saver (1 h) / Heartbeat Only. See [Power modes](#power-modes). |
| Battery Voltage / Level / Charge Rate | MAX17048. Left in its automatic hibernate (~3µA), **not** `max17048.sleep_mode`, so it keeps tracking solar charge while the ESP32 sleeps. |
| Solar Voltage | ADC on D0 (`solar_adc_pin`; use GPIO2 if the `J_ADC_SEL` cap is on D2). Scale factor 10.09. |
| Solar Charger State | Derived from the panel voltage. See the [solar charger state table](#solar-charger-state-from-the-adc). |
| Last Wake Reason (`Usage`, `Batched Usage`, `Heartbeat`, `Power On` ...), WiFi signal, CPU temperature, IP, BSSID, Connected | Diagnostics |

The AHT20 enclosure sensor from the previous board is included, commented out, for the I2C headers. If you build from GitHub, add it in your local YAML instead (see [Optional: add an external I2C sensor](#optional-add-an-external-i2c-sensor)). The INA3221 is replaced by the on-board MAX17048 and solar ADC.

## Home Assistant setup
### Flow rate
A Derivative helper on **Total Water Usage** gives the flow rate. Settings → Helpers → Derivative: time unit *minutes*, time window ~2 min. In Normal mode every pulse arrives as it happens, so the gauge follows the flow live. In a battery-saver mode usage arrives in batches, so read the rate as an average over the batch period.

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
HA only sees what the device reports, so detection latency is the report cadence: a few seconds in Normal mode, up to the batch period (15 min / 1 h) in a battery-saver mode, and up to a heartbeat interval in Heartbeat Only.

### Other
- `utility_meter` on Total Water Usage for daily/monthly usage.
- OTA: queue the update in the Device Builder (2026.7.0+). It's delivered at the next wake that connects (any report). Or turn on **Prevent Sleep** first.

## Low-battery rule
The hardware UVLO cuts 3V3 at VBAT 3.30V (~2–3% SOC). The MAX17048 `ALRT` pin is not used (see SPEC.md, Fuel gauge).
- **There are no separate low-battery entities.** **Battery Level** shows the charge, and **Power Mode** shows how the device is operating.
- **For an alert,** use an HA automation on **Battery Level** below 15%. That leaves ~10% of pack capacity (over 1Ah on a 4P pack, weeks of runtime) above the UVLO.
- As the battery drops, the [power modes](#power-modes) cut reporting back step by step: batched every 15 min at SOC < 10%, hourly at < 5%, heartbeat only at VCELL < 3.40 V.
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
| Staying connected to HA, with light sleep (Normal mode during a flow) | ~2–4 mAh/h (~0.5–1.1 µAh/s), not yet measured |
| Staying connected to HA, without light sleep (WiFi power save only) | ~25 mAh/h (~7 µAh/s) |
| LP-core pulse count (C6) | a few nAh per pulse |

Typical day in Normal mode (10 flushes, 2 showers, 1 h of sprinklers): ~6–10 mAh with light sleep (~40 mAh without), against ~1.1 mAh/day (board floor plus heartbeat) with no use. The LP core's 30 s timer runs add only µAh/day. See [When it reports](#when-it-reports) for more examples.

## XIAO ESP32-C6 over Thread
`xiao-esp32c6-thread.yaml` drops WiFi and deep sleep. The device stays attached to a Thread parent as a **Sleepy End Device** (`openthread: device_type: MTD` with a `poll_period`): the 802.15.4 radio is off except for a short data poll every 15 s. Between events the chip is in automatic light sleep (`power_management: esp32_power_management`, `enable_light_sleep: true`). The HA API connection stays open, so a report is one short radio burst rather than a boot and reconnect. It needs **ESPHome ≥ 2026.12.0**.

> **Status: config validated (`esphome config`), not tested on hardware.** OpenThread with light sleep on the C6 is new in ESPHome (power management arrived in 2026.11). An open issue ([esphome#19094](https://github.com/esphome/esphome/issues/19094), 2026.8) reports a C6 abort with hand-enabled light sleep; the component now includes a tick-overflow guard aimed at that kind of crash, but nobody has confirmed it on a C6. Measure the current before deploying.

### Power-saving options compared
Estimates for the board (41 µA floor in deep sleep). Light-sleep and Thread figures are not measured on this board.

| | Idle day | Typical day (10 flushes, 2 showers, 1 h sprinklers) | Running toilet (0.1 L meter) | Live usage in HA |
|---|---|---|---|---|
| WiFi + deep sleep, no light sleep (the WiFi configs before light sleep) | ~1.1 mAh | ~40 mAh | ~600 mAh | ~5 s (boot + connect) |
| **WiFi + deep sleep + light sleep while awake (`xiao-esp32c6.yaml`)** | **~1.1 mAh** | **~6–10 mAh** | **~50–100 mAh** | **~5 s** |
| Thread + deep sleep | ~1.1 mAh | ~40 mAh or more | ~600 mAh or more | ~6–10 s, less reliable |
| **Thread SED + light sleep (`xiao-esp32c6-thread.yaml`)** | **~2.5–10 mAh** | **~3–11 mAh** | **~3–12 mAh** | **~1 s** |

- **Light sleep while awake (WiFi):** now in the WiFi configs. Connected-and-idle drops from ~25 mA to ~2–4 mA, and `next_pulse_wait` rose to its new break-even of 3 min, so most flows are one connection. See [Light sleep while awake](#light-sleep-while-awake) for how it's set up and the untested light sleep / deep sleep combination.
- **Thread + deep sleep:** no gain.
  - A cold Thread attach plus SRP registration takes as long as a WiFi connect or longer. Community reports give 6–8 s typical, with ~15% of wakes failing inside 45 s.
  - The radio draws ~28 mA in receive, plus the CPU.
  - Before deep sleep, ESPHome clears the SRP registration only on the device, so the border router keeps advertising the device in mDNS for the SRP lease (OpenThread default 2 h). HA's reconnect and the Device Builder's offline→online wake detection both key off mDNS, so neither sees a sleeping device "come back". Expect missed reports and queued OTAs that never fire.
- **Thread SED + light sleep:** the cost is almost independent of usage. Estimated budget:
  - C6 light-sleep floor: ~35–55 µA;
  - wakes for the 1 s loop/pulse check and lwIP timers: ~20–150 µA;
  - 15 s polls at 10 dBm: ~10–30 µA;
  - the rest of the board: ~34 µA.
  - For scale, an nRF52840 doing the same with `keepalive: 5min` measured 17 µA ([esphome#22705](https://github.com/esphome/esphome/pull/22705)). The C6's sleep floor is much higher.
  - It loses to WiFi + deep sleep on a no-use day. Against the WiFi config with light sleep it wins only on busy days, and on a leak: ~10 instead of ~50–100 mAh/day.

### How it behaves
- **Counting:** the LP core program is unchanged and counts every pulse. Its wake rules are set to off and `hp_awake` stays 1, so it never wakes the CPU; the CPU reads the count every second.
- **Reports:** only a usage report is due, never a wake:

  | Power mode | Usage reports | Poll period |
  |---|---|---|
  | Normal | the first pulse after a quiet spell within ~1 s, then at most every `report_interval` (5 s) | `poll_period` (15 s) |
  | Battery Saver (15 min / 1 h), Heartbeat Only | with the telemetry, every `telemetry_interval` (15 min) | `saver_poll_period` (120 s) |

  The thresholds and hysteresis are the WiFi config's (`next_power_mode()`). Saver modes save much less here than with WiFi, because a report costs only a radio burst. So all of them report every 15 min here, whatever their names say (the names are shared with the WiFi configs). The mode is re-checked with every telemetry report.
- **Telemetry:** `publish_all` (battery, solar, CPU temperature, Thread parent RSSI, role, attach attempts, parent changes and the water total) every `telemetry_interval`, fixed at 15 min in every power mode, and each time a client connects. There is no **Heartbeat interval** setting as in the WiFi builds: the device is always connected, so nothing has to prove it's alive. Estimated cost: ~0.3 mAh/day (not measured).
- **HA → device latency:** anything sent to the device (commands, settings, ping answers) waits at the parent until the device's next poll, so it takes up to 15 s (120 s in the saver modes). Reports from the device don't wait for a poll.
- **After a boot the radio polls every 250 ms** (`boot_poll_period`) until 30 s after HA connects, or for 2 min if it doesn't. HA's connection takes several exchanges, and at the normal poll each one would wait up to 15 s. The radio isn't left always on, because a device that joins Thread that way has to rejoin when it starts to sleep, and that drops HA. The LED blinks evenly (250 ms on, 250 ms off) until HA connects, for at most 3 min.
- **The device calls HA too** (`api: outgoing_connection`). HA normally opens the connection, but can wait up to 60 s between tries. So when HA hasn't connected within 5 s of a boot or a disconnect, the device opens the connection itself, and retries every 5 s to 5 min.
  - It calls the address HA last connected from (kept in flash), so HA must have connected once. Needs HA 2026.10 or later, with TCP port 6054 reachable from the Thread network.
  - HA refuses the call while it still thinks the old connection is alive. After a quick reset that can take up to ~5 min (`api_keepalive`). After a long outage, such as an empty battery, HA has already given up on it.
- **While HA is disconnected the poll period is 15 s in every power mode**, once the fast polls after a boot have ended. HA allows 30–60 s for each step of a connection, so at the saver modes' 120 s it could never reconnect. The 120 s poll starts 2 min after HA connects. A long HA outage costs no more than Normal mode's polling. If HA goes down without closing the connection (power cut, hardware failure), the device notices through the API keepalive, up to ~10 min later.
- **API keepalive (`api_keepalive`, 5 min):** a check that the HA connection still works, not a reporting or Thread setting. After 5 min without hearing from HA, the device pings it; with no answer for another 5 min it drops the connection, so HA can reconnect. The answer waits for a poll, so keep `saver_poll_period` well under 5 min.
- **Log lines at the default `log_level: WARN`** (tag `water`): boot reason, build time, battery and antenna; Thread attached or lost, with the parent RSSI; API clients connecting and disconnecting; every change of power mode, radio (fast polls, poll period or always on) and solar charger state; and a status summary with each telemetry report. While HA isn't connected there is also a "Waiting for HA" line every 15 s for the first 3 min after a boot, then every 5 min. If those lines stop, the firmware has frozen.
- **Log streaming** can lag for the same reason. For bench work, set `poll_period: "0"` (radio always on) and `log_level: DEBUG` in your local YAML, and remove both before deploying.
- **No deep sleep component at all:** this avoids the light sleep / deep sleep combination the docs warn about. Flash saves are `on_shutdown`, every minute while the total changes, `ota: on_end` and **Sync Meter Reading**. LP RAM still covers restarts, crashes and watchdog resets.
- **GPIO outputs** (RF switch power and select, LED) use `hold_state: true`. On the C6, `power_down_peripherals` (on by default) can otherwise drop an output's level during light sleep. Nothing here deep sleeps, so the holds never keep the RF switch powered in deep sleep.
- **`loop_interval: 1000ms`:** component loops run once a second instead of every 16 ms. Intervals and delays still run on time, and network events still wake the loop at once.
- **Not in this build:** WiFi, Improv BLE, the WiFi signal and BSSID sensors, the HA time source, connection backoff and spare-solar awake time. None of them has a job when the device never sleeps.

### Provisioning (Thread credentials)
- **ESPHome has no runtime commissioning for Thread:** there is no Improv, BLE commissioning or Thread joiner. The network credentials (the Active Operational Dataset) are compiled into the firmware from `thread_tlv` in `secrets.yaml`:
  1. In HA: Settings → Devices & services → **Thread** → Configure → ⓘ on the preferred network → copy **Active dataset TLVs** (a long hex string). It contains the network key: keep it in `secrets.yaml` only (git-ignored).
  2. Add it to `secrets.yaml` as `thread_tlv` and build.
- **Every boot uses the compiled dataset** (`force_dataset: true`), not the copy in flash. OpenThread rewrites that copy at each boot, and a power cut at that moment can leave it without the network key. Without `force_dataset` the device then never joins again ("not attached" in the log). A rarer form of the damage makes it restart over and over, and needs a flash erase over USB.
- **If the Thread network changes** (new network, key or channel), update `thread_tlv` and flash the device while the old network still works. Otherwise it goes back to the old settings at its next boot.
- **USB is needed only for a blank XIAO.** A board already running `xiao-esp32c6.yaml` can take the Thread firmware as an ordinary queued OTA over WiFi. It reboots onto Thread with the dataset compiled in. The count carries over: the global ids match, so both builds use the same flash records, and the WiFi build's `ota: on_end` saves the total first.
- **Rollback guard:** after any OTA, if HA hasn't connected within `rollback_timeout` (10 min), the device marks the new firmware invalid and boots the previous one from the other OTA slot (`esp_ota_mark_app_invalid_rollback_and_reboot()`). Typical causes are a wrong dataset, no Thread router in range, or HA unable to route to the Thread network. So a bad WiFi → Thread update falls back to WiFi by itself. It needs the bootloader's app rollback, which ESPHome builds in by default (`enable_ota_rollback`). The WiFi build's log line "Bootloader rollback: ..." confirms it.
- **Network side:**
  - A Thread border router that HA knows. Any of these work: the OpenThread Border Router add-on on a ZBT-1/ZBT-2, an Apple or Google border router (share its credentials into HA from the companion app), or an ESPHome C6 border router (experimental since 2026.11).
  - A **mains-powered Thread router within range of the meter**: a border router, a Thread plug or an ESPHome FTD. The meter only ever attaches as a child.
  - HA must route IPv6 to the Thread prefix. HA OS accepts the border router's route advertisements; a Docker host may need `accept_ra_rt_info_max_plen=64`.
  - HA discovers the device through the border router's SRP advertising proxy (`watermeter1.local`).

### OTA over Thread
- **Just install** from HA or the Device Builder. There is nothing to turn on first. Expect up to 15 s before the upload starts.
- **How it works:** ESPHome's docs say OTA doesn't work while `poll_period` is above 0, because each exchange would wait for a poll. So the device checks once a second for a client on the OTA port (3232). At the upload's first packet it sets the poll period to 0 (radio always on), and the rest runs at full speed. It goes back to polling 2 min after the last OTA connection, or on the reboot into the new firmware.
- **Why the first packet gets through:** the uploader waits 20 s for a connection, longer than the 15 s poll, and tries at least 5 times. Keep `poll_period` under 20 s.
- **In the Battery Saver modes** the poll is 120 s, so the first tries usually time out. A later one may get through because the radio stays on for 2 min after the first packet arrives. If it fails, install again straight away, or let the battery charge first.
- **Blocked when the battery is critical** (**Power Mode** = `Heartbeat Only`, below 3.40 V). The device leaves the radio on its 120 s poll, so the upload times out before it starts, and the device logs "OTA blocked: battery critical". It works again once the cell is back at 3.50 V. A flash over USB is never blocked. OTA stays allowed at a merely low battery, because the update may be the fix for a drain.
- The rollback guard covers Thread → Thread updates as well.

### Verify the Thread build
- [ ] `esphome compile` passes (`openthread.set_poll_period` with a lambda, `esp_ota_mark_app_invalid_rollback_and_reboot`, `api::global_api_server` in lambdas).
- [ ] **Light sleep engages:** on battery, with USB unplugged, measure the average over 10+ min. Target ~0.1–0.4 mA board total. If it reads tens of mA, something holds a power-management lock: build once with `profiling: true` and print `esp_pm_dump_locks(stdout)` over serial.
- [ ] Stable for 24 h with light sleep on (no `esp_vApplicationIdleHook` aborts; **Last Boot Reason** stays put).
- [ ] **Thread Role** is `child`, and **Thread Parent RSSI** is better than about −85 dBm. Raise `thread_tx_power` if it isn't. Check RSSI is the same with the external antenna before and after hours of light sleep (the RF switch pins are held).
- [ ] Solar Voltage and the MAX17048 read correctly after hours of light sleep (peripheral power-down restores the ADC and I2C).
- [ ] Pulses: each pulse reaches HA within ~1 s, a fast flow reports every ~5 s, and nothing is missed or doubled.
- [ ] After a boot, HA connects well within 2 min. About 30 s later the log shows "Radio: sleeping, polls every 15 s", with no "Thread: lost the network" after it. With HA off, the radio changes to 15 s polls after 2 min.
- [ ] **Empty-battery recovery:** disconnect the battery for 15 min (so HA gives up on the old connection), then reconnect it. The device joins Thread and reports to HA without help. Repeat it a few times.
- [ ] In a battery-saver mode, HA reconnects after an HA restart, and the poll period is 120 s again about 2 min later (DEBUG log).
- [ ] HA commands arrive within one poll period, and HA doesn't drop the connection over a day (5 min keepalive).
- [ ] Install works with nothing turned on first (log: "OTA client connected: radio always on"). After a cancelled upload the radio goes back to polling within ~2 min.
- [ ] With the cell below 3.40 V (**Power Mode** = `Heartbeat Only`), an install fails without starting and the meter keeps counting.
- [ ] **Rollback guard, on the bench:** OTA a Thread build with a wrong `thread_tlv` onto a board running the WiFi build. After 10 min it should be back on WiFi, with the count intact.
- [ ] Power modes change the poll period (log line "Power mode: ...", then "Radio: ...").

### Pulse input test
`pulse-test.yaml` finds out why an installed board counts no pulses. It's a temporary add-on for `xiao-esp32c6-thread.yaml` that switches off the LP core and light sleep at boot. The main CPU then reads D1 every 20 ms and counts the pulses itself, into the same total. Add it to your local YAML, flash, and run some water:

```yaml
packages:
  water_meter:
    url: https://github.com/rwalker777/esp32-solar-water-pulse-meter
    ref: main
    files:
      - ESPHome-configs/xiao-esp32c6-thread.yaml
      - ESPHome-configs/pulse-test.yaml
    refresh: 0s
```

| **Pulse Test** in HA | Meaning |
|---|---|
| Pulses counted | The meter, cable and board work. The fault is in the LP core program or light sleep |
| `D1 has not gone low` | No signal from the meter: the meter, cable, plug or an open `D_PULSE` joint |
| `Weak signal` | D1 drops but not below the logic threshold, as with a transistor output |
| `D1 is always low` | Contact closed the whole time, or the cable is shorted or wet |
| `D_PULSE looks backwards` | At boot, with the chip's pull-down on, D1 stayed well above the normal ~0.15 V: current reaches it from `R_METER` through the diode |

- **Take it out again after the test:** the CPU never sleeps, so it uses tens of mA.
- The upper voltage reads below 3.3 V because the ADC loads the 1M pull-up. Only the low voltages are accurate.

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
- **Time base:** the RTC timer (48-bit, keeps counting in deep sleep). The main CPU pushes the calibrated slow-clock rate to `cfg_slow_clk_hz` on every boot. The QT Py has no 32 kHz crystal, so it's the ~136 kHz RC oscillator, which drifts a few % with temperature: the battery-saver batch periods are approximate, as on the C6.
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
  - `Usage` on every pulse in Normal mode;
  - `Batched Usage` in a battery-saver mode: a pulse within 15 min of a report goes out 15 min after that report. To test, raise the thresholds in `next_power_mode()` for a build (e.g. 10% → 90%);
  - `Heartbeat` at the anchor-aligned slots.

  Pulses keep counting while the device is awake.
- [ ] The LP timer (`wakeup_period: 30s`) runs alongside the `lp_io` wakeup: `ulp_runs` increases ~2/min with no pulses.
- [ ] Press **Restart** (or do an OTA) after a few pulses. The log should show `Recovered N pulses from LP RAM` and the total should be unchanged. After a power cycle it should show `LP RAM not valid` and resume from flash.
- [ ] A parked magnet (reed held closed) causes no repeated wakes. Check that `ulp_runs` increases by about 2 per pulse.
- [ ] The `deep_sleep` component leaves the ULP wake source enabled (it's enabled by `esp32_ulp`, `wakeup_from_sleep: true`).
- [ ] RF switch: GPIO3 low powers it, and GPIO14 selects the antenna (ON = external, as in the previous config).
- [ ] Normal mode: a steady flow (pulses < 3 min apart) is one wake. The device stays connected, Total Water Usage updates on every pulse, and it sleeps ~3 min after the last pulse. Pulses 4 min apart give one wake per pulse. Measure the connected current and the charge per wake, and set `next_pulse_wait` from them (see [Next-pulse wait](#next-pulse-wait)).
- [ ] **Light sleep** (see [Light sleep while awake](#light-sleep-while-awake)), on battery with USB unplugged:
  - Connected and idle (Prevent Sleep on, no flow) averages a few mA, not ~25 mA. If it doesn't, something holds a power-management lock: build once with `profiling: true` and print `esp_pm_dump_locks(stdout)` over serial. Until it's fixed, set `next_pulse_wait` back to `"20000"`.
  - Deep sleep still works with light sleep on: the device enters and leaves it on time (heartbeat at the anchor), pulses still wake it, and the deep-sleep current is unchanged (~41µA, so the released pin holds don't leave the RF switch powered).
  - The antenna still works after minutes connected in light sleep: WiFi signal is unchanged with the external antenna (C6: the RF switch holds).
  - A queued OTA still installs on a wake, safe mode never triggers over 15+ wakes, and a fresh OTA isn't rolled back.
  - Pressing reset with the access point off still offers Improv BLE (BLE now starts only then).
  - Solar Voltage and the MAX17048 read correctly after a long connected period (C6: peripheral power-down restores the ADC and I2C).
- [ ] Power modes: **Power Mode** follows the thresholds both ways with the hysteresis, a change is logged, and the mode survives a power cycle.
- [ ] Do 15+ short usage wakes in a row (tap a pulse, wait 30 s, repeat). The device must **not** enter safe mode, and the Last Wake Reason should never show safe mode.
- [ ] Connection failures:
  - With HA stopped, a usage wake sleeps ~10 s after boot and the log counts the failures. During a long flow, wakes space out (backoff).
  - With the access point off, pressing reset opens Improv BLE for 3 min; a sleep wake doesn't.
- [ ] OTA during a long flow: the total after the update equals the total before plus the pulses during the upload.
- [ ] Measure the deep-sleep current (target: ~41µA board total, including the ~6µA temperature guard).
- [ ] **QT Py S3 only:**
  - `esphome compile` builds `ulp_s3/pulse_counter.c` (`ulp_riscv_gpio_get_level`, `ulp_riscv_gpio_wakeup_clear`, `ulp_riscv_delay_us`, the `RTC_GPIO_PIN0_*` and `RTC_CNTL_TIME*` registers) and `ulp_riscv_helpers.h` (`esp_clk_slowclk_cal_get`);
  - with no pulses, `ulp_runs` increases ~2/min (30 s timer) while asleep and awake. If it doesn't increase at all, the timer and pin wake don't work together: report it;
  - each pulse adds ~2 to `ulp_runs` (close + open), also in deep sleep. A parked magnet adds no runs;
  - `ulp_cfg_slow_clk_hz` reads ~136000, and in Battery Saver (15 min) a pulse soon after a report goes out as `Batched Usage` close to 15 min after that report;
  - every pulse is counted at the meter's fastest flow (no misses, no doubles);
  - the RTC domain stays on in deep sleep (pulses are counted while asleep);
  - the NeoPixel is dark and GPIO38 off during deep sleep;
  - deep-sleep current matches the C6 (no polling cost);
  - Restart after a few pulses shows `Recovered N pulses from ULP RAM`.
