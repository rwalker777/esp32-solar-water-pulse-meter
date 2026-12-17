# esp32-solar-water-pulse-meter
Solar powered ESP32 water pulse meter: a carrier PCB for a Seeed XIAO (or Adafruit QT Py) ESP32 board that counts water-meter reed-switch pulses in deep sleep and reports them to Home Assistant through ESPHome.

## Features
- Pulse counting in deep sleep by the ESP32's low-power coprocessor (C6 LP core / S3 ULP RISC-V). The main CPU wakes only to report, so no pulses are missed.
- Single-cell 18650 pack (e.g. 4P) with hardware over-discharge protection, a 3.30V UVLO and a MAX17048 fuel gauge.
- 12V solar panel charging through a CN3791 MPPT charger, plus 500mA USB-C backup charging (TP4056) with a charge LED.
- Battery-temperature guard: an on-board thermistor (coupled to the pack through a thermal pad) or an off-board probe stops both chargers below ~1°C and above ~43°C.
- Solar panel voltage on an ADC input. It also shows the charger state, so no extra status pins are needed.
- Isolated, filtered pulse input suited to long meter cable runs.
- Recovers from a flat battery with no intervention once solar returns.
- Spare I2C and GPIO headers for external sensors.

## Repository layout
| Path | Contents |
|---|---|
| [SPEC.md](SPEC.md) | Hardware specification: power architecture, GPIO mapping, board compatibility, panel compatibility, I2C peripherals and radio guidance, sleep current budget, manufacturing rules, final-review items |
| `index.tsx`, [components/](components/) | [tscircuit](https://tscircuit.com) PCB design (MPPT charger, battery power, battery-temperature guard, ESP32 + sensors, telemetry) and custom part footprints in `components/parts/` |
| [ESPHome-configs/](ESPHome-configs/) | ESPHome firmware. See [ESPHome.md](ESPHome-configs/ESPHome.md) |

## Supported boards
The carrier is wired by XIAO D-pin position, so any XIAO / QT Py footprint ESP32 board fits with a YAML pin change. Ready-made configs:

| Board | Config | Pulse counting |
|---|---|---|
| Seeed XIAO ESP32-C6 | `xiao-esp32c6.yaml` | LP core, woken by each pin transition |
| Adafruit QT Py ESP32-S3 | `qtpy-esp32s3.yaml` | ULP RISC-V, woken by each pin transition. Move the `J_ADC_SEL` cap to ADC–D2 |

Other boards are covered in the [board compatibility table](SPEC.md#board-compatibility) and in [ESPHome.md](ESPHome-configs/ESPHome.md#other-boards).

> **Status:** the firmware has not yet been compiled or tested on hardware. See [Verify on first build](ESPHome-configs/ESPHome.md#verify-on-first-build).

## Hardware development

```shell
npm install
npm run dev
```

Run `npm run build` to generate the circuit and `npm run check` to validate source diagnostics.

## Firmware
Requires ESPHome ≥ 2026.12.0 with the ESP-IDF framework.

```shell
cd ESPHome-configs
cp secrets.yaml.example secrets.yaml   # fill in WiFi and the API key
esphome run xiao-esp32c6.yaml          # or qtpy-esp32s3.yaml
```

How the device decides when to report, and the Home Assistant setup (flow rate, leak detection, Energy dashboard), are described in [ESPHome.md](ESPHome-configs/ESPHome.md).
