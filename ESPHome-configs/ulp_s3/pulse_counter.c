/*
 * ULP RISC-V water-meter pulse counter for the Adafruit QT Py ESP32-S3 (ESPHome esp32_ulp).
 *
 * Same job, rules and shared variables as the C6 LP-core version (ulp/pulse_counter.c),
 * but the S3 ULP cannot be started by a pin change, so it POLLS: the ULP timer
 * (esp32_ulp wakeup_period = cfg_poll_ms) runs this program every 20 ms, asleep or awake,
 * so every pulse is counted exactly once by this program.
 *
 * Input: carrier D1 = QT Py A1 = GPIO17 = RTC_GPIO17. The carrier pulls it high (1M) and
 * the reed switch pulls it low (~0.6V) through the 100k/100nF isolated input (10 ms RC).
 * A pulse is counted on each confirmed high -> low transition.
 *
 * Debounce: a new level counts only once two consecutive samples agree (stable for
 * 1-2 poll periods, 20-40 ms). The RC already removes reed bounce; this rejects single-
 * sample noise. Both the closed and open phase of a pulse must last >= 2 polls (40 ms), so
 * the maximum rate is ~12 pulses/s at 50 % duty (fastest residential meter: 0.1 L/pulse at
 * ~60 L/min = 10 pulses/s). A parked magnet just reads low every poll: no extra cost.
 *
 * Time is kept by counting runs (tick * cfg_poll_ms). The ULP timer runs from the RTC RC
 * oscillator (a few % off) and the program's own run time adds to each period, so the
 * minute-scale rules below are approximate - fine for reporting decisions.
 *
 * With p = unreported pulses and age = time since the last report, it wakes the main CPU:
 *   COUNT: p >= cfg_wake_every_n  and  age >= cfg_min_interval_s   (sustained flow)
 *   DELAY: p >= 1                 and  age >= cfg_max_delay_s      (trickle flow)
 * Either threshold set to 0 disables that rule.
 *
 * RTC slow memory (where this program and its variables live) survives software, panic
 * and watchdog resets, not power loss; the main CPU recovers pulse_total with magic +
 * pulse_total_chk before reloading (see ulp_helpers.h). If this program ever traps, the
 * main CPU is woken with ESP_SLEEP_WAKEUP_COCPU_TRAP_TRIG and reloads it the same way.
 *
 * Every global below is visible to ESPHome lambdas as ulp_<name>. Keep shared
 * variables uint32_t.
 */
#include <stdint.h>
#include <stdbool.h>
#include "ulp_riscv.h"
#include "ulp_riscv_utils.h"
#include "ulp_riscv_gpio.h"

#define PULSE_PIN       GPIO_NUM_17

#define PULSE_MAGIC     0x57A7E12Du   /* must match water_meter::PULSE_MAGIC */

#define WAKE_COUNT      0x01u
#define WAKE_DELAY      0x02u

/* ---- Configuration, written by the main CPU on every boot ---- */
uint32_t cfg_wake_every_n = 10;       /* COUNT: pulses per report (0 = off) */
uint32_t cfg_min_interval_s = 60;     /* COUNT: no count report sooner than this after the last */
uint32_t cfg_max_delay_s = 3600;      /* DELAY: unreported usage is reported within this (0 = off) */
uint32_t cfg_poll_ms = 20;            /* must equal esp32_ulp wakeup_period (used as the clock) */

/* ---- Shared state ---- */
uint32_t magic = PULSE_MAGIC;          /* validity marker for recovery after a reset */
uint32_t pulse_total = 0;             /* pulses since this program was loaded */
uint32_t pulse_total_chk = ~0u ^ PULSE_MAGIC;  /* always ~pulse_total ^ PULSE_MAGIC */
uint32_t reported_total = 0;          /* main CPU: pulse_total at its last report */
uint32_t mark_report = 0;             /* main CPU sets 1 when it reports; ULP timestamps it */
uint32_t wake_reason = 0;             /* WAKE_* bits accumulated since the main CPU cleared it */
uint32_t hp_awake = 1;                /* main CPU sets 1 at boot, 0 just before deep sleep */
uint32_t last_level = 1;              /* last confirmed pin level; main CPU seeds it at load */
uint32_t ulp_runs = 0;                /* diagnostics: ULP runs (wraps after ~2.7 years at 20 ms) */
uint32_t hp_conn_fails = 0;           /* main-CPU scratch: consecutive failed connects (survives deep sleep) */

/* ---- Private state (kept between runs: the ULP start-up code does not re-init RAM) ---- */
static uint32_t prev_sample = 1;
static uint64_t tick = 0;             /* runs since load = time / cfg_poll_ms */
static uint64_t report_tick = 0;      /* tick of the last report */
static bool have_report_tick = false;

static uint64_t s_to_ticks(uint32_t s)
{
    uint32_t poll = cfg_poll_ms ? cfg_poll_ms : 20;
    return ((uint64_t)s * 1000u) / poll;
}

/* Apply the COUNT / DELAY rules and wake the main CPU if needed. */
static void evaluate(void)
{
    uint32_t reason = 0;
    if (mark_report) {                     /* main CPU just reported: restart the age clock */
        mark_report = 0;
        report_tick = tick;
        have_report_tick = true;
    }

    uint32_t p = pulse_total - reported_total;
    uint64_t age = have_report_tick ? tick - report_tick : UINT64_MAX;

    if (cfg_wake_every_n && p >= cfg_wake_every_n && age >= s_to_ticks(cfg_min_interval_s)) {
        reason |= WAKE_COUNT;
    }
    if (cfg_max_delay_s && p >= 1 && age >= s_to_ticks(cfg_max_delay_s)) {
        reason |= WAKE_DELAY;
    }

    if (reason) {
        wake_reason |= reason;
        if (!hp_awake) {
            hp_awake = 1;                  /* don't re-trigger until the main CPU sleeps again */
            report_tick = tick;            /* re-stamped by mark_report after the report */
            have_report_tick = true;
            ulp_riscv_wakeup_main_processor();
        }
        /* If the main CPU is already awake it is reporting live anyway. */
    }
}

int main(void)
{
    ulp_runs++;
    tick++;

    uint32_t level = ulp_riscv_gpio_get_level(PULSE_PIN) ? 1u : 0u;
    if (level == prev_sample && level != last_level) {   /* stable for 2 samples: confirmed */
        last_level = level;
        if (level == 0) {
            pulse_total++;
            pulse_total_chk = ~pulse_total ^ PULSE_MAGIC;
        }
    }
    prev_sample = level;

    evaluate();
    return 0;                              /* halts until the next ULP timer period */
}
