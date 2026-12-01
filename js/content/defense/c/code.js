// C sources for part c. Each was compiled with gcc -Wall -Wextra -std=c11 (plus ASan/UBSan) and run against a test harness on the host.
import { C } from './util.js';

export const CAN_AUTH = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#define AUTH_TAG_LEN  4u     /* truncated MAC bytes carried in the frame */
#define AUTH_OVERHEAD 5u     /* 1 counter byte + 4 tag bytes */
#define AUTH_WINDOW   16u    /* how far ahead of the last accepted counter we look */
#define CAN_MAX_DLC   8u

/* Full 16-byte MAC (for example AES-CMAC) from the crypto library. */
void mac_compute(const uint8_t key[16], const uint8_t *msg, size_t len, uint8_t out[16]);

struct auth_rx {
    uint8_t  key[16];
    uint32_t last_ctr;       /* highest counter accepted so far; kept in non-volatile memory */
    uint32_t fail_count;     /* read by the monitoring task */
};

/* Frame payload layout: data[0..n-1] | counter low byte | tag[4].
 * Returns true, and updates state, only for an authentic and fresh frame. */
bool auth_frame_accept(struct auth_rx *rx, uint16_t can_id,
                       const uint8_t *payload, size_t len)
{
    uint8_t  msg[2u + 4u + (CAN_MAX_DLC - AUTH_OVERHEAD)];
    uint8_t  full[16];
    uint8_t  diff = 0u;
    size_t   data_len;
    uint32_t ctr;

    if (len < AUTH_OVERHEAD || len > CAN_MAX_DLC) {
        return false;
    }
    if (rx->last_ctr > UINT32_MAX - 0x100u) {
        return false;                        /* counter exhausted: the key must be replaced */
    }
    data_len = len - AUTH_OVERHEAD;

    /* Rebuild the full counter: the smallest value above last_ctr with this low byte. */
    ctr = (rx->last_ctr & ~(uint32_t)0xFFu) | payload[data_len];
    if (ctr <= rx->last_ctr) {
        ctr += 0x100u;
    }
    if (ctr - rx->last_ctr > AUTH_WINDOW) {
        rx->fail_count++;
        return false;
    }

    /* The MAC covers the identifier, the full counter and the data. */
    msg[0] = (uint8_t)(can_id >> 8);
    msg[1] = (uint8_t)can_id;
    msg[2] = (uint8_t)(ctr >> 24);
    msg[3] = (uint8_t)(ctr >> 16);
    msg[4] = (uint8_t)(ctr >> 8);
    msg[5] = (uint8_t)ctr;
    memcpy(&msg[6], payload, data_len);
    mac_compute(rx->key, msg, 6u + data_len, full);

    for (size_t i = 0; i < AUTH_TAG_LEN; i++) {
        diff |= (uint8_t)(full[i] ^ payload[data_len + 1u + i]);
    }
    if (diff != 0u) {
        rx->fail_count++;
        return false;                        /* state untouched by a forgery */
    }
    rx->last_ctr = ctr;                      /* only now */
    return true;
}
`;

export const CERT_TIME = C`
#include <stdbool.h>
#include <stdint.h>

enum cert_time {
    CERT_TIME_VALID,        /* clock is trusted and inside the validity period */
    CERT_TIME_NOT_YET,      /* clock is trusted and before notBefore */
    CERT_TIME_EXPIRED,      /* certainly past notAfter */
    CERT_TIME_UNCHECKED     /* clock not trusted and expiry could not be ruled out or in */
};

struct dev_clock {
    bool     synced;        /* set after an authenticated time source was used this boot */
    uint64_t now;           /* seconds since the epoch; meaningful only if synced */
    uint64_t floor;         /* max(firmware build time, last trusted time saved to flash) */
};

enum cert_time cert_time_check(const struct dev_clock *clk,
                               uint64_t not_before, uint64_t not_after)
{
    if (clk->synced) {
        if (clk->now < not_before) { return CERT_TIME_NOT_YET; }
        if (clk->now > not_after)  { return CERT_TIME_EXPIRED; }
        return CERT_TIME_VALID;
    }
    /* Real time is unknown, but it cannot be earlier than the floor. */
    if (clk->floor > not_after) {
        return CERT_TIME_EXPIRED;
    }
    return CERT_TIME_UNCHECKED;
}
`;

export const TOKEN_BUCKET = C`
#include <stdbool.h>
#include <stdint.h>

struct bucket {
    uint32_t capacity;      /* largest burst allowed, in requests */
    uint32_t refill_ms;     /* one request is earned every refill_ms milliseconds */
    uint32_t tokens;        /* requests that may be served right now */
    uint32_t last_ms;       /* tick time up to which tokens have been credited */
};

void bucket_init(struct bucket *b, uint32_t capacity, uint32_t refill_ms, uint32_t now_ms)
{
    b->capacity  = capacity;
    b->refill_ms = refill_ms;
    b->tokens    = capacity;
    b->last_ms   = now_ms;
}

/* Call once per incoming request, before doing any expensive work for it. */
bool bucket_take(struct bucket *b, uint32_t now_ms)
{
    uint32_t elapsed = now_ms - b->last_ms;          /* correct across tick wrap */
    uint32_t earned  = elapsed / b->refill_ms;

    if (earned >= b->capacity - b->tokens) {
        b->tokens  = b->capacity;                    /* full: discard the surplus */
        b->last_ms = now_ms;
    } else {
        b->tokens  += earned;
        b->last_ms += earned * b->refill_ms;         /* keep the unused remainder */
    }
    if (b->tokens == 0u) {
        return false;
    }
    b->tokens--;
    return true;
}
`;
