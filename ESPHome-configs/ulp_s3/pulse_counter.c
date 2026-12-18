/*
 * ULP RISC-V water-meter pulse counter for the Adafruit QT Py ESP32-S3 (ESPHome esp32_ulp).
 *
 * Same job, rules and shared variables as the C6 LP-core version (ulp/pulse_counter.c).
 * The ULP keeps running while the main CPU is in deep sleep AND while it is awake, so
 * every pulse is counted exactly once by this program.
 *
 * Input: carrier D1 = QT Py A1 = GPIO17 = RTC_GPIO17. The carrier pulls it high (1M) and
 * the reed switch pulls it low (~0.6V) through the 100k/100nF isolated input (10 ms RC).
 * A pulse is counted on each high -> low transition.
 *
 * Started by the pin, not polled: esp32_ulp only offers the ULP timer on S2/S3, so the
 * main CPU also sets RTC_CNTL_ULP_CP_GPIO_WAKEUP_ENA after loading this program
 * (ulp_riscv_helpers.h, ulp_pin_wake_start). The RTC IO wakeup that starts the ULP is
 * level-triggered only, so - exactly like the C6 - each run reads the pin, then arms the
 * wakeup for the OPPOSITE level and clears the latched wake. Reed closes -> wake on LOW ->
 * count, arm HIGH; reed opens -> wake on HIGH -> arm LOW. A parked magnet (reed held
 * closed) costs no extra runs. ESP-IDF has no ULP-side helper for the wake level, so it
 * is written to the pin's RTC_GPIO_PINn_REG (the same register rtc_gpio_wakeup_enable sets).
 *
 * The program also runs every esp32_ulp wakeup_period (ULP timer, 30 s), so time-based
 * rules work with no pulse arriving, and a missed arming is repaired within 30 s. With
 * p = unreported pulses and age = time since the last report, it wakes the main CPU when:
 *   COUNT: p >= cfg_wake_every_n  and  age >= cfg_min_interval_s   (Normal mode: every pulse)
 *   DELAY: p >= 1                 and  age >= cfg_max_delay_s      (battery saver: batched)
 * The main CPU sets the thresholds before every sleep, from its power mode (ESPHome.md).
 * Either threshold set to 0 disables that rule.
 *
 * Time base: the RTC timer (48-bit, RTC slow clock, keeps counting in deep sleep). The
 * main CPU pushes the calibrated slow-clock rate as cfg_slow_clk_hz on every boot. The
 * QT Py has no 32 kHz crystal, so the clock is the ~136 kHz RC oscillator: calibrated at
 * boot, it drifts with temperature by a few % - fine for reporting decisions.
 *
 * Debounce is fixed at MIN_PULSE_INTERVAL_MS (50 ms = 20 pulses/s max), the same as the
 * C6: above the >=20 ms mains-noise hold-off the input needs, and ~2x the fastest
 * residential meter (0.1 L/pulse at ~60 L/min = 10 pulses/s).
 *
 * RTC slow memory (where this program and its variables live) survives software, panic
 * and watchdog resets, not power loss; the main CPU recovers pulse_total with magic +
 * pulse_total_chk before reloading (see ulp_riscv_helpers.h). If this program ever traps,
 * the main CPU is woken with ESP_SLEEP_WAKEUP_COCPU_TRAP_TRIG and reloads it the same way.
 *
 * Every global below is visible to ESPHome lambdas as ulp_<name>. Keep shared
 * variables uint32_t.
 */
#include <stdint.h>
#include <stdbool.h>
#include "ulp_riscv.h"
#include "ulp_riscv_utils.h"
#include "ulp_riscv_gpio.h"
#include "soc/rtc_cntl_reg.h"
#include "soc/rtc_io_reg.h"

#define PULSE_PIN       GPIO_NUM_17   /* RTC_GPIO17 (S3: RTC GPIO n = GPIO n) */
#define MIN_PULSE_INTERVAL_MS 50u     /* debounce: see header comment */
#define SETTLE_US       2000u         /* re-read delay before sampling (input RC is 10 ms) */

/* RTC_GPIO_PINn_REG INT_TYPE values. Only the level types can start the ULP. */
#define RTCIO_INT_LOW_LEVEL   4u
#define RTCIO_INT_HIGH_LEVEL  5u

#define PULSE_MAGIC     0x57A7E12Du   /* must match water_meter::PULSE_MAGIC */

#define WAKE_COUNT      0x01u
#define WAKE_DELAY      0x02u

/* ---- Configuration, written by the main CPU on every boot ---- */
uint32_t cfg_wake_every_n = 1;        /* COUNT: wake at this many unreported pulses (0 = off) */
uint32_t cfg_min_interval_s = 0;      /* COUNT: not sooner than this after the last report */
uint32_t cfg_max_delay_s = 0;         /* DELAY: unreported usage is reported within this (0 = off) */
uint32_t cfg_slow_clk_hz = 136000;    /* RTC timer rate; the main CPU pushes the calibrated value */

/* ---- Shared state ---- */
uint32_t magic = PULSE_MAGIC;          /* validity marker for recovery after a reset */
uint32_t pulse_total = 0;             /* pulses since this program was loaded */
uint32_t pulse_total_chk = ~0u ^ PULSE_MAGIC;  /* always ~pulse_total ^ PULSE_MAGIC */
uint32_t reported_total = 0;          /* main CPU: pulse_total at its last report */
uint32_t mark_report = 0;             /* main CPU sets 1 when it reports; ULP timestamps it */
uint32_t wake_reason = 0;             /* WAKE_* bits accumulated since the main CPU cleared it */
uint32_t hp_awake = 1;                /* main CPU sets 1 at boot, 0 just before deep sleep */
uint32_t last_level = 1;              /* last confirmed pin level; main CPU seeds it at load */
uint32_t ulp_runs = 0;                /* diagnostics: ULP runs (pin + timer) */
uint32_t hp_conn_fails = 0;           /* main-CPU scratch: consecutive failed connects (survives deep sleep) */

/* The linker drops globals this program never uses (--gc-sections), and then ESP-IDF exports
   no ulp_<name> for them. A volatile read in main() keeps the ones only the main CPU uses. */
#define KEEP_SHARED(var) ((void) *(volatile uint32_t *) &(var))

/* ---- Private state (kept between runs: the ULP start-up code does not re-init RAM) ---- */
static uint64_t last_pulse_tick = 0;
static bool have_last_pulse = false;
static uint64_t report_tick = 0;      /* RTC timer tick of the last report */
static bool have_report_tick = false;

/* RTC timer, in RTC slow-clock ticks (same read as IDF's rtc_timer_ll_get_cycle_count). */
static uint64_t rtc_now(void)
{
    SET_PERI_REG_MASK(RTC_CNTL_TIME_UPDATE_REG, RTC_CNTL_TIME_UPDATE);
    uint64_t t = READ_PERI_REG(RTC_CNTL_TIME0_REG);
    t |= ((uint64_t) READ_PERI_REG(RTC_CNTL_TIME1_REG)) << 32;
    return t;
}

static uint64_t ms_to_ticks(uint64_t ms)
{
    uint32_t hz = cfg_slow_clk_hz ? cfg_slow_clk_hz : 136000u;
    return ms * hz / 1000u;
}

static uint64_t s_to_ticks(uint32_t s)
{
    return ms_to_ticks((uint64_t) s * 1000u);
}

/* Arm the RTC IO wakeup that starts the ULP (int_type = RTCIO_INT_LOW_LEVEL / _HIGH_LEVEL). */
static void arm_pin_wake(uint32_t int_type)
{
    REG_SET_FIELD(RTC_GPIO_PIN0_REG + PULSE_PIN * 4, RTC_GPIO_PIN0_INT_TYPE, int_type);
    REG_SET_FIELD(RTC_GPIO_PIN0_REG + PULSE_PIN * 4, RTC_GPIO_PIN0_WAKEUP_ENABLE, 1);
}

/* Count a confirmed high->low transition. */
static void on_pulse(uint64_t now)
{
    if (have_last_pulse && now - last_pulse_tick < ms_to_ticks(MIN_PULSE_INTERVAL_MS)) {
        return;                            /* chatter / noise: not a new pulse */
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
            ulp_riscv_wakeup_main_processor();
        }
        /* If the main CPU is already awake it is reporting live anyway. */
    }
}

int main(void)
{
    KEEP_SHARED(magic);
    KEEP_SHARED(hp_conn_fails);

    ulp_runs++;
    ulp_riscv_delay_us(SETTLE_US);
    uint64_t now = rtc_now();

    uint32_t level = ulp_riscv_gpio_get_level(PULSE_PIN) ? 1u : 0u;
    if (level != last_level) {
        last_level = level;
        if (level == 0) {
            on_pulse(now);
        }
    }

    evaluate(now);

    /* Arm for the opposite of the current level, so the next transition starts us again,
       then clear the latched wake. If the pin has already changed, the level wake
       re-asserts at once and the next run sees it. */
    arm_pin_wake(level ? RTCIO_INT_LOW_LEVEL : RTCIO_INT_HIGH_LEVEL);
    ulp_riscv_gpio_wakeup_clear();
    return 0;                              /* halts until the next pin change or ULP timer period */
}
