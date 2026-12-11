// C sources shown in part e. Generated verbatim from files compiled with gcc -Wall -Wextra -std=c11 and run on the host.
// EVLOG_C was also run under -fsanitize=address,undefined with the tests in EVLOG_TEST_C.
const C = (strings: TemplateStringsArray, ...vals: unknown[]) => String.raw(strings, ...vals).replace(/^\n/, '');

export const EVLOG_C = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define EVLOG_CAPACITY   16u    /* records kept; a product sizes this from its flash budget */
#define EVLOG_BURST      4u     /* records one event code may write back to back */
#define EVLOG_REFILL_S   60u    /* then one more record per code every 60 s */

enum { EVT_BOOT = 1, EVT_VERIFY_FAIL, EVT_UPDATE_RESULT, EVT_AUTH_FAIL, EVT_AUTH_OK,
       EVT_DEBUG_PORT, EVT_CONFIG_CHANGE, EVT_WDT_RESET, EVT_FAULT, EVT_SUPPRESSED,
       EVT_CODE_COUNT };

typedef struct {
    uint32_t seq;           /* counts every record ever written; never reused */
    uint32_t uptime_s;      /* seconds since this boot: monotonic, needs no trusted clock */
    uint16_t boot_count;    /* which boot the uptime belongs to */
    uint8_t  code;          /* one of EVT_* */
    uint8_t  flags;
    uint32_t arg;           /* compact argument; never a secret */
    uint32_t chain;         /* integrity value linking this record to the one before */
} evt_record_t;

typedef struct {
    evt_record_t rec[EVLOG_CAPACITY];
    uint32_t head;          /* slot the next record goes into */
    uint32_t count;         /* valid records, at most EVLOG_CAPACITY */
    uint32_t next_seq;
    uint32_t anchor;        /* chain value just before the oldest surviving record */
    uint32_t last_chain;    /* chain value of the newest record */
    uint16_t boot_count;
    uint32_t last_refill_s;
    uint8_t  tokens[EVT_CODE_COUNT];
    uint32_t suppressed[EVT_CODE_COUNT];
} evlog_t;

/* PLACEHOLDER, NOT CRYPTOGRAPHIC: 32-bit FNV-1a. Anyone can recompute it, and
 * collisions are easy to find. A product replaces evlog_link() with a vetted MAC. */
uint32_t fnv1a32(const uint8_t *p, size_t n)
{
    uint32_t h = 2166136261u;                   /* FNV offset basis */
    for (size_t i = 0; i < n; i++) {
        h ^= p[i];
        h *= 16777619u;                         /* FNV prime */
    }
    return h;
}

static void put_le32(uint8_t *p, uint32_t v)
{
    p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); p[2] = (uint8_t)(v >> 16); p[3] = (uint8_t)(v >> 24);
}

/* Integrity value of a record: covers the previous chain value and every field. */
static uint32_t evlog_link(uint32_t prev, const evt_record_t *r)
{
    uint8_t b[20];

    put_le32(&b[0], prev);
    put_le32(&b[4], r->seq);
    put_le32(&b[8], r->uptime_s);
    b[12] = (uint8_t)r->boot_count; b[13] = (uint8_t)(r->boot_count >> 8);
    b[14] = r->code; b[15] = r->flags;
    put_le32(&b[16], r->arg);
    return fnv1a32(b, sizeof b);
}

void evlog_init(evlog_t *log, uint16_t boot_count, uint32_t first_seq, uint32_t anchor)
{
    *log = (evlog_t){ .next_seq = first_seq, .anchor = anchor, .last_chain = anchor,
                      .boot_count = boot_count };
    for (size_t c = 0; c < EVT_CODE_COUNT; c++) {
        log->tokens[c] = EVLOG_BURST;
    }
}

static void evlog_store(evlog_t *log, uint32_t uptime_s, uint8_t code, uint32_t arg)
{
    evt_record_t *r = &log->rec[log->head];

    if (log->count == EVLOG_CAPACITY) {
        log->anchor = r->chain;                 /* the oldest record is about to go */
    } else {
        log->count++;
    }
    *r = (evt_record_t){ .seq = log->next_seq++, .uptime_s = uptime_s,
                         .boot_count = log->boot_count, .code = code, .arg = arg };
    r->chain = evlog_link(log->last_chain, r);
    log->last_chain = r->chain;
    log->head = (log->head + 1u) % EVLOG_CAPACITY;
}

/* Returns true if the event was recorded, false if the rate limit absorbed it. */
bool evlog_append(evlog_t *log, uint32_t uptime_s, uint8_t code, uint32_t arg)
{
    if (code == 0u || code >= EVT_CODE_COUNT || code == EVT_SUPPRESSED) {
        return false;
    }
    while (uptime_s - log->last_refill_s >= EVLOG_REFILL_S) {
        log->last_refill_s += EVLOG_REFILL_S;
        for (size_t c = 0; c < EVT_CODE_COUNT; c++) {
            if (log->tokens[c] < EVLOG_BURST) {
                log->tokens[c]++;
            }
        }
    }
    if (log->tokens[code] == 0u) {
        if (log->suppressed[code] < 0x00FFFFFFu) {
            log->suppressed[code]++;            /* count it, do not store it */
        }
        return false;
    }
    log->tokens[code]--;
    if (log->suppressed[code] != 0u) {          /* say how much was left out */
        evlog_store(log, uptime_s, EVT_SUPPRESSED, ((uint32_t)code << 24) | log->suppressed[code]);
        log->suppressed[code] = 0u;
    }
    evlog_store(log, uptime_s, code, arg);
    return true;
}

/* Oldest record is index 0. Returns NULL past the end. */
const evt_record_t *evlog_get(const evlog_t *log, uint32_t i)
{
    if (i >= log->count) {
        return NULL;
    }
    return &log->rec[(log->head + EVLOG_CAPACITY - log->count + i) % EVLOG_CAPACITY];
}

#define EVLOG_END_MISMATCH 0xFFFFFFFFu

/* Recompute the chain from the anchor. Returns count when the log is intact, the
 * index of the first bad record otherwise, or EVLOG_END_MISMATCH when every stored
 * record verifies but the newest one is not the one last_chain was computed for. */
uint32_t evlog_verify(const evlog_t *log)
{
    uint32_t prev = log->anchor;

    for (uint32_t i = 0; i < log->count; i++) {
        const evt_record_t *r = evlog_get(log, i);

        if (i > 0u && r->seq != evlog_get(log, i - 1u)->seq + 1u) {
            return i;                           /* a record is missing or reordered */
        }
        if (evlog_link(prev, r) != r->chain) {
            return i;                           /* a field or the link was altered */
        }
        prev = r->chain;
    }
    return (prev == log->last_chain) ? log->count : EVLOG_END_MISMATCH;
}
`;

export const EVLOG_TEST_C = C`
#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "evlog.c"

int main(void)
{
    /* Published FNV-1a 32-bit test vectors */
    assert(fnv1a32((const uint8_t *)"", 0) == 0x811c9dc5u);
    assert(fnv1a32((const uint8_t *)"a", 1) == 0xe40c292cu);
    assert(fnv1a32((const uint8_t *)"foobar", 6) == 0xbf9cf968u);

    static evlog_t log, copy;
    evlog_init(&log, 7, 1000, 0x12345678u);
    assert(evlog_verify(&log) == 0 && log.count == 0);

    /* a few events, spaced so the limiter does not act */
    for (uint32_t i = 0; i < 5; i++) assert(evlog_append(&log, i * 100u, EVT_CONFIG_CHANGE, i));
    assert(log.count == 5 && evlog_verify(&log) == 5);
    assert(evlog_get(&log, 0)->seq == 1000 && evlog_get(&log, 4)->seq == 1004);
    assert(evlog_get(&log, 5) == NULL);
    assert(!evlog_append(&log, 500, 0, 0) && !evlog_append(&log, 500, EVT_SUPPRESSED, 0) && !evlog_append(&log, 500, 200, 0));

    /* wrap the ring several times: still verifies, oldest seq advances, anchor follows */
    for (uint32_t i = 0; i < 50; i++) assert(evlog_append(&log, 1000u + i * 100u, EVT_BOOT, i));
    assert(log.count == EVLOG_CAPACITY && evlog_verify(&log) == EVLOG_CAPACITY);
    assert(evlog_get(&log, 0)->seq == 1055u - EVLOG_CAPACITY && evlog_get(&log, EVLOG_CAPACITY - 1)->seq == 1054);

    /* tamper with an argument in the 6th-oldest record */
    copy = log;
    ((evt_record_t *)evlog_get(&copy, 5))->arg ^= 1u;
    assert(evlog_verify(&copy) == 5);
    /* tamper with a code */
    copy = log;
    ((evt_record_t *)evlog_get(&copy, 0))->code = EVT_AUTH_OK;
    assert(evlog_verify(&copy) == 0);
    /* remove a middle record by copying its neighbour over it */
    copy = log;
    *(evt_record_t *)evlog_get(&copy, 8) = *evlog_get(&copy, 9);
    assert(evlog_verify(&copy) == 8);
    /* drop the newest record (truncate) without fixing last_chain */
    copy = log;
    copy.head = (copy.head + EVLOG_CAPACITY - 1u) % EVLOG_CAPACITY; copy.count--;
    assert(evlog_verify(&copy) == EVLOG_END_MISMATCH);
    /* ...but an attacker who also rewrites last_chain is NOT caught by an unkeyed chain */
    copy.last_chain = evlog_get(&copy, copy.count - 1)->chain;
    assert(evlog_verify(&copy) == copy.count);

    /* flood: 100000 auth failures in 100 s must not evict the boot record */
    evlog_init(&log, 8, 5000, log.last_chain);
    assert(evlog_append(&log, 0, EVT_BOOT, 0xB007u));
    uint32_t stored = 0;
    for (uint32_t i = 0; i < 100000u; i++) stored += evlog_append(&log, 1u + i / 1000u, EVT_AUTH_FAIL, i) ? 1u : 0u;
    assert(stored == EVLOG_BURST + 1u);              /* burst of 4, one refill at 60 s */
    assert(evlog_get(&log, 0)->code == EVT_BOOT);
    assert(log.count == 1u + EVLOG_BURST + 2u);      /* boot, 4, SUPPRESSED, 1 */
    assert(evlog_get(&log, 5)->code == EVT_SUPPRESSED);
    assert(evlog_get(&log, 5)->arg == (((uint32_t)EVT_AUTH_FAIL << 24) | (60000u - 1000u - EVLOG_BURST)));
    assert(evlog_verify(&log) == log.count);
    /* another class is unaffected by the flood */
    assert(evlog_append(&log, 101, EVT_UPDATE_RESULT, 1));
    printf("seq of last record %u, suppressed still pending %u\n", (unsigned)evlog_get(&log, log.count - 1)->seq, (unsigned)log.suppressed[EVT_AUTH_FAIL]);
    puts("evlog: all tests passed");
    return 0;
}
`;

export const LOGCHECK_C = C`
/* logcheck.c - consistency checks on a transcribed event log.
 * Build: gcc -Wall -Wextra -std=c11 -o logcheck logcheck.c */
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct { uint32_t seq; uint32_t boot; uint32_t uptime_s; } row_t;

/* Device copy of the RG-200 log, unit 0417 (fictional), transcribed from the lab text. */
static const row_t device_log[] = {
    {4398, 212, 0},      {4399, 212, 41},     {4400, 212, 86441},  {4401, 212, 172841},
    {4402, 212, 259241}, {4403, 212, 345641}, {4404, 212, 432041}, {4405, 212, 518441},
    {4406, 212, 551930}, {4407, 212, 551934}, {4408, 212, 551938}, {4409, 212, 551942},
    {4410, 212, 552002}, {4411, 212, 552002}, {4412, 212, 552062}, {4413, 212, 552062},
    {4414, 212, 552097}, {4415, 212, 552150}, {4416, 212, 552171}, {4417, 212, 552260},
    {4418, 212, 552262}, {4419, 212, 552263}, {4420, 212, 552270},
    {4421, 213, 0},      {4422, 213, 38},
    {4430, 213, 1912},
    {4431, 214, 0},
    {4432, 215, 0},      {4433, 215, 20},     {4434, 215, 21},     {4435, 215, 1385},
};

/* Returns the number of findings and prints one line for each. */
static unsigned check(const row_t *r, size_t n)
{
    unsigned findings = 0;

    for (size_t i = 1; i < n; i++) {
        const row_t *a = &r[i - 1], *b = &r[i];

        if (b->seq <= a->seq) {
            printf("seq %u follows %u: sequence number repeated or moved backwards\n", (unsigned)b->seq, (unsigned)a->seq);
            findings++;
        } else if (b->seq != a->seq + 1u) {
            printf("gap: %u record(s) missing between seq %u and seq %u\n",
                   (unsigned)(b->seq - a->seq - 1u), (unsigned)a->seq, (unsigned)b->seq);
            findings++;
        }
        if (b->boot < a->boot) {
            printf("seq %u: boot counter moved backwards (%u -> %u)\n", (unsigned)b->seq, (unsigned)a->boot, (unsigned)b->boot);
            findings++;
        } else if (b->boot > a->boot + 1u) {
            printf("seq %u: boot counter skipped from %u to %u\n", (unsigned)b->seq, (unsigned)a->boot, (unsigned)b->boot);
            findings++;
        } else if (b->boot == a->boot && b->uptime_s < a->uptime_s) {
            printf("seq %u: uptime moved backwards within boot %u\n", (unsigned)b->seq, (unsigned)b->boot);
            findings++;
        } else if (b->boot == a->boot + 1u && b->uptime_s != 0u && b->seq == a->seq + 1u) {
            printf("seq %u: boot %u does not start with uptime 0\n", (unsigned)b->seq, (unsigned)b->boot);
            findings++;
        }
    }
    return findings;
}

int main(void)
{
    /* Self-test on a tiny log with one of each defect, so a clean result means something. */
    static const row_t bad[] = { {1, 5, 0}, {2, 5, 10}, {4, 5, 9}, {5, 4, 0}, {5, 6, 3}, {6, 7, 5} };
    if (check(bad, sizeof bad / sizeof bad[0]) != 6u) {
        puts("self-test FAILED");
        return 1;
    }
    puts("--- self-test passed; device log follows ---");
    unsigned n = check(device_log, sizeof device_log / sizeof device_log[0]);
    printf("%u finding(s) in %u records\n", n, (unsigned)(sizeof device_log / sizeof device_log[0]));
    return 0;
}
`;
