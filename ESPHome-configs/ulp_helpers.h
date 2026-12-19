#pragma once
// Main-CPU helpers for the XIAO ESP32-C6 LP-core pulse counter (ulp/pulse_counter.c).
// The QT Py ESP32-S3 (ULP RISC-V) uses ulp_riscv_helpers.h instead.
#include <cmath>
#include <cstdio>
#include <string>
#include "esphome/core/helpers.h"
#include "esphome/core/time.h"
#include "driver/rtc_io.h"
#include "esp_ota_ops.h"
#include "esp_sleep.h"
#include "esp_system.h"
#include "lwip/priv/tcp_priv.h"

namespace water_meter {

// XIAO ESP32-C6 D1 = GPIO1 = LP_GPIO1 (LP IO domain, GPIO0-7).
static const gpio_num_t PULSE_GPIO = GPIO_NUM_1;

// Must match PULSE_MAGIC in the ULP program.
static const uint32_t PULSE_MAGIC = 0x57A7E12D;

// ULP wake-reason bits.
static const uint32_t WAKE_COUNT = 0x01;
static const uint32_t WAKE_DELAY = 0x02;

// True for wakes requested by the LP core (report and go back to sleep quickly).
inline bool is_ulp_wake() {
  return esp_reset_reason() == ESP_RST_DEEPSLEEP && esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_ULP;
}

// True if the LP-core variables still hold a valid count from before this reset
// (LP SRAM survives software/panic/watchdog resets, not power loss).
inline bool ulp_ram_valid(uint32_t magic, uint32_t total, uint32_t chk) {
  return magic == PULSE_MAGIC && chk == (~total ^ PULSE_MAGIC);
}

// Hand D1 to the LP IO domain. The carrier has external pull-ups (1M on D1, 100k on the
// meter line), so the internal ones stay off. Returns the current level.
inline int pulse_pin_init() {
  rtc_gpio_init(PULSE_GPIO);
  rtc_gpio_set_direction(PULSE_GPIO, RTC_GPIO_MODE_INPUT_ONLY);
  rtc_gpio_pullup_dis(PULSE_GPIO);
  rtc_gpio_pulldown_dis(PULSE_GPIO);
  return rtc_gpio_get_level(PULSE_GPIO);
}

// Arm the LP-IO wakeup for the opposite of the current level (the ULP re-arms it after that).
inline void pulse_pin_arm(int level) {
  rtc_gpio_wakeup_enable(PULSE_GPIO, level ? GPIO_INTR_LOW_LEVEL : GPIO_INTR_HIGH_LEVEL);
}

// Power-on or reset-button boot: the user is at the device (Improv BLE setup is offered).
inline bool user_boot() {
  esp_reset_reason_t rr = esp_reset_reason();
  return rr == ESP_RST_POWERON || rr == ESP_RST_EXT;
}

// ---- Power modes (see ESPHome.md, "Power modes") ----
// Normal reports every pulse; the battery-saver modes batch usage; the last mode reports
// usage only with the heartbeat. Each mode is entered below its entry threshold and left
// only above a higher exit threshold, so it doesn't flip on every wake:
//                    enters at                      leaves at
//   Saver (15 min)   SOC < 10%                      SOC >= 13%
//   Saver (1 h)      SOC < 5% or VCELL < 3.50 V     SOC >= 8% and VCELL >= 3.55 V
//   Heartbeat Only   VCELL < 3.40 V (= Battery Critical)   VCELL >= 3.50 V
enum PowerMode : uint8_t { MODE_NORMAL = 0, MODE_SAVER_15 = 1, MODE_SAVER_60 = 2, MODE_HEARTBEAT = 3 };

inline const char *power_mode_name(uint8_t m) {
  switch (m) {
    case MODE_NORMAL: return "Normal";
    case MODE_SAVER_15: return "Battery Saver (15 min)";
    case MODE_SAVER_60: return "Battery Saver (1 h)";
    case MODE_HEARTBEAT: return "Heartbeat Only";
    default: return "Unknown";
  }
}

// Next power mode from the fuel gauge's state of charge (%) and cell voltage (V).
inline uint8_t next_power_mode(uint8_t cur, float soc, float v) {
  if (cur > MODE_HEARTBEAT) cur = MODE_NORMAL;
  if (std::isnan(soc) || std::isnan(v)) return cur;      // no reading: keep the mode
  uint8_t enter = MODE_NORMAL;                           // what the entry thresholds call for
  if (soc < 10.0f) enter = MODE_SAVER_15;
  if (soc < 5.0f || v < 3.50f) enter = MODE_SAVER_60;
  if (v < 3.40f) enter = MODE_HEARTBEAT;
  if (enter >= cur) return enter;                        // same or worse: change at once
  uint8_t m = cur;                                       // recovering: step up past each exit
  while (m > enter) {
    bool up = m == MODE_HEARTBEAT ? v >= 3.50f
            : m == MODE_SAVER_60  ? (soc >= 8.0f && v >= 3.55f)
                                  : soc >= 13.0f;
    if (!up) break;
    m--;
  }
  return m;
}

// ULP wake rules (COUNT: every_n unreported pulses, not sooner than min_interval_s after the
// last report; DELAY: any unreported pulse, max_delay_s after the last report; 0 = off).
struct UlpRules {
  uint32_t every_n, min_interval_s, max_delay_s;
};

// HA-outage backoff: while connects keep failing, usage wakes space out (1, 2, 4, 8, 16 min),
// so an outage during a long flow costs ~1 failed wake every 16 min, not one per pulse.
// Capped at 16 min so HA gets the usage soon after it comes back; the battery-saver modes
// already space wakes out when the battery is low.
static const uint32_t BACKOFF_MAX_S = 960;
inline uint32_t backoff_s(uint32_t fails) {
  if (fails == 0) return 0;
  uint32_t s = 30;
  for (uint32_t i = 0; i < fails && s < BACKOFF_MAX_S; i++) s *= 2;
  return s > BACKOFF_MAX_S ? BACKOFF_MAX_S : s;
}

inline UlpRules ulp_rules(uint8_t mode, uint32_t fails) {
  uint32_t b = backoff_s(fails);
  switch (mode) {
    case MODE_NORMAL: return {1, b, 0};                  // every pulse
    case MODE_SAVER_15: return {0, 0, b > 900 ? b : 900};  // batched, 15 min
    case MODE_SAVER_60: return {0, 0, 3600};             // batched, 1 h
    default: return {0, 0, 0};                           // usage only with the heartbeat
  }
}

// ---- Thread config only (xiao-esp32c6-thread.yaml) ----
// Least time between usage reports in each power mode; 0 = usage goes out only with the
// telemetry report (telemetry_interval), which also restarts this clock. A report is due
// once this long has passed since the last one, so in Normal mode the first pulse after a
// quiet spell goes out at once.
inline uint32_t report_gap_ms(uint8_t mode, uint32_t normal_ms) {
  switch (mode) {
    case MODE_NORMAL: return normal_ms;
    case MODE_SAVER_15: return 900000;
    case MODE_SAVER_60: return 3600000;
    default: return 0;
  }
}

// True while any TCP client is connected, or connecting, to this local port. Used to spot an OTA
// upload at its first packet, long before ESPHome's ota on_begin.
inline bool tcp_client_on_port(uint16_t port) {
  esphome::LwIPLock lock;
  for (struct tcp_pcb *pcb = tcp_active_pcbs; pcb != nullptr; pcb = pcb->next) {
    if (pcb->local_port == port) return true;
  }
  return false;
}

// Mark the running firmware invalid and boot the previous one (ESP-IDF app rollback). The
// device resets at once, without ESPHome's shutdown hooks, so safe_mode can't confirm the image
// first. Returns only on failure, e.g. no other valid app in the OTA slots.
inline esp_err_t rollback_firmware() { return esp_ota_mark_app_invalid_rollback_and_reboot(); }

// Human-readable boot / wake reason.
inline std::string boot_reason(uint32_t ulp_reason, bool ota_reboot) {
  esp_reset_reason_t rr = esp_reset_reason();
  if (rr == ESP_RST_DEEPSLEEP) {
    esp_sleep_wakeup_cause_t wc = esp_sleep_get_wakeup_cause();
    if (wc == ESP_SLEEP_WAKEUP_ULP) {
      if (ulp_reason & WAKE_COUNT) return "Usage";
      if (ulp_reason & WAKE_DELAY) return "Batched Usage";
      return "ULP Wake";
    }
    if (wc == ESP_SLEEP_WAKEUP_TIMER) return "Heartbeat";
    char buf[32];
    snprintf(buf, sizeof(buf), "Sleep Unknown (%d)", (int) wc);
    return buf;
  }
  switch (rr) {
    case ESP_RST_SW: return ota_reboot ? "OTA Update" : "Reboot";
    case ESP_RST_POWERON: return "Power On";
    case ESP_RST_BROWNOUT: return "Brownout (Low Voltage)";
    case ESP_RST_PANIC: return "Software Crash";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT: return "Watchdog Timeout";
    default: {
      char buf[32];
      snprintf(buf, sizeof(buf), "System Failure (%d)", (int) rr);
      return buf;
    }
  }
}

// Milliseconds until the next heartbeat. Heartbeats fall on anchor + k * interval
// (interval a divisor of 24 h, so the same slots every day). If the next slot is closer than
// min(60 min, interval / 2) it is skipped, so a usage wake just before a slot doesn't cause a
// back-to-back report. Without valid time, or with an empty anchor, it's a plain interval.
inline uint32_t sleep_ms(uint32_t interval_h, const char *anchor, const esphome::ESPTime &now) {
  if (interval_h < 1 || interval_h > 24) interval_h = 24;
  uint32_t interval_min = interval_h * 60;
  int h = 0, m = 0;
  if (!anchor || !*anchor || !now.is_valid() || sscanf(anchor, "%d:%d", &h, &m) != 2)
    return interval_min * 60000UL;
  int cur = now.hour * 60 + now.minute;
  int since = ((cur - (h * 60 + m)) % (int) interval_min + (int) interval_min) % (int) interval_min;
  uint32_t next = interval_min - (uint32_t) since;        // 1 .. interval_min minutes
  uint32_t skip = interval_min / 2 < 60 ? interval_min / 2 : 60;
  if (next <= skip) next += interval_min;
  return next * 60000UL - (uint32_t) now.second * 1000UL;
}

}  // namespace water_meter
