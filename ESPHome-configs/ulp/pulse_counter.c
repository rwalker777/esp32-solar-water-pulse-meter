/*
 * LP-core water-meter pulse counter for the XIAO ESP32-C6 (ESPHome esp32_ulp).
 *
 * Runs on the C6 LP core, which keeps running while the main CPU is in deep sleep
 * AND while it is awake, so every pulse is counted exactly once by this program.
 *
 * Input: XIAO D1 = GPIO1 = LP_IO_NUM_1. The carrier pulls it high (1M) and the reed
 * switch pulls it low (~0.6V) through the 100k/100nF isolated input. A pulse is
 * counted on each high -> low transition.
 *
 * Edge detection with level wakeups: each run reads the pin, then arms the LP-IO
 * wakeup for the OPPOSITE level. Reed closes -> wake on LOW -> count, arm HIGH;
 * reed opens -> wake on HIGH -> arm LOW. A parked magnet (reed held closed) therefore
 * costs no extra wakeups, and this works whether or not the IDF version supports
 * edge-triggered LP-IO wakeup.
 *
 * The program runs on every pin transition AND every esp32_ulp wakeup_period (LP timer,
 * 30 s), so time-based rules work even when no pulse arrives. With p = unreported pulses
 * and age = time since the last report, it wakes the main CPU when:
 *   COUNT: p >= cfg_wake_every_n  and  age >= cfg_min_interval_s   (Normal mode: every pulse)
 *   DELAY: p >= 1                 and  age >= cfg_max_delay_s      (battery saver: batched)
 * The main CPU sets the thresholds before every sleep, from its power mode (ESPHome.md).
 * Either threshold set to 0 disables that rule. Leak / flood detection is left to
 * Home Assistant, which sees the whole usage history.
 *
 * Debounce is fixed at MIN_PULSE_INTERVAL_MS (50 ms = 20 pulses/s max): above the
 * >=20 ms mains-noise hold-off the input needs, and ~2x the fastest residential meter
 * (0.1 L/pulse at ~60 L/min = 10 pulses/s).
 *
 * Survives software resets: LP SRAM keeps its contents through OTA reboots, restarts,
 * crashes and watchdog resets (only a power loss clears it). Before reloading this
 * program on such a boot, the main CPU checks magic + pulse_total_chk and, if they are
 * valid, recovers pulse_total so no pulses are lost. (The LP core cannot write flash:
 * flash belongs to the main-CPU power domain, which is off in deep sleep.)
 *
 * Every global below is visible to ESPHome lambdas as ulp_<name>. Keep shared
 * variables uint32_t (ESP-IDF exports them as uint32_t).
 */
#include <stdint.h>
#include <stdbool.h>
#include "ulp_lp_core.h"
#include "ulp_lp_core_utils.h"
#include "ulp_lp_core_gpio.h"
#include "ulp_lp_core_lp_timer_shared.h"

#define PULSE_PIN       LP_IO_NUM_1
#define MIN_PULSE_INTERVAL_MS 50u     /* debounce: see header comment */
#define SETTLE_US       2000u         /* re-read delay before sampling (input RC is 10 ms) */

#define PULSE_MAGIC     0x57A7E12Du   /* must match water_meter::PULSE_MAGIC */

#define WAKE_COUNT      0x01u
#define WAKE_DELAY      0x02u

/* ---- Configuration, written by the main CPU on every boot ---- */
uint32_t cfg_wake_every_n = 1;        /* COUNT: wake at this many unreported pulses (0 = off) */
uint32_t cfg_min_interval_s = 0;      /* COUNT: not sooner than this after the last report */
uint32_t cfg_max_delay_s = 0;         /* DELAY: unreported usage is reported within this (0 = off) */

/* ---- Shared state ---- */
uint32_t magic = PULSE_MAGIC;          /* validity marker for recovery after a reset */
uint32_t pulse_total = 0;             /* pulses since this program was loaded */
uint32_t pulse_total_chk = ~0u ^ PULSE_MAGIC;  /* always ~pulse_total ^ PULSE_MAGIC */
uint32_t reported_total = 0;          /* main CPU: pulse_total at its last report */
uint32_t mark_report = 0;             /* main CPU sets 1 when it reports; LP core timestamps it */
uint32_t wake_reason = 0;             /* WAKE_* bits accumulated since the main CPU cleared it */
uint32_t hp_awake = 1;                /* main CPU sets 1 at boot, 0 just before deep sleep */
uint32_t last_level = 1;              /* last confirmed pin level; main CPU seeds it at load */
uint32_t ulp_runs = 0;                /* diagnostics: LP-core runs (pin + timer) */
uint32_t hp_conn_fails = 0;           /* main-CPU scratch: consecutive failed connects (survives deep sleep) */

/* The linker drops globals this program never uses (--gc-sections), and then ESP-IDF exports
   no ulp_<name> for them. A volatile read in main() keeps the ones only the main CPU uses. */
#define KEEP_SHARED(var) ((void) *(volatile uint32_t *) &(var))

/* ---- Private state (not shared) ---- */
static uint64_t last_pulse_tick = 0;
static bool have_last_pulse = false;
static uint64_t report_tick = 0;      /* LP timer tick of the last report */
static bool have_report_tick = false;

static uint64_t s_to_ticks(uint32_t s)
{
    return ulp_lp_core_lp_timer_calculate_sleep_ticks((uint64_t)s * 1000000ULL);
}

/* Count a confirmed high->low transition. */
static void on_pulse(uint64_t now)
{
    if (have_last_pulse) {
        uint64_t debounce = ulp_lp_core_lp_timer_calculate_sleep_ticks((uint64_t)MIN_PULSE_INTERVAL_MS * 1000ULL);
        if (now - last_pulse_tick < debounce) {
            return;                        /* chatter / noise: not a new pulse */
        }
    }
    last_pulse_tick = now;
    have_last_pulse = true;

    pulse_total++;
    pulse_total_chk = ~pulse_total ^ PULSE_MAGIC;
}

/* Apply the COUNT / DELAY rules and wake the main CPU if needed. */
static void evaluate(uint64_t now)
{
    uint32_t reason = 0;
    if (mark_report) {                     /* main CPU just reported: restart the age clock */
        mark_report = 0;
        report_tick = now;
        have_report_tick = true;
    }

    uint32_t p = pulse_total - reported_total;
    uint64_t age = have_report_tick ? now - report_tick : UINT64_MAX;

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
            report_tick = now;             /* re-stamped by mark_report after the report */
            have_report_tick = true;
            ulp_lp_core_wakeup_main_processor();
        }
        /* If the main CPU is already awake it is reporting live anyway. */
    }
}

int main(void)
{
    KEEP_SHARED(magic);
    KEEP_SHARED(hp_conn_fails);

    ulp_runs++;
    ulp_lp_core_delay_us(SETTLE_US);
    uint64_t now = ulp_lp_core_lp_timer_get_cycle_count();

    uint32_t level = ulp_lp_core_gpio_get_level(PULSE_PIN) ? 1u : 0u;
    if (level != last_level) {
        last_level = level;
        if (level == 0) {
            on_pulse(now);
        }
    }

    evaluate(now);

    /* Arm for the opposite of the current level, so the next transition wakes us.
       The LP timer (wakeup_period) also re-runs this program every 30 s. */
    ulp_lp_core_gpio_wakeup_enable(PULSE_PIN, level ? GPIO_INTR_LOW_LEVEL : GPIO_INTR_HIGH_LEVEL);
    ulp_lp_core_gpio_clear_intr_status();
    return 0;
}
