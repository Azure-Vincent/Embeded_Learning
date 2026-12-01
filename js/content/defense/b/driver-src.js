// The fictional sensor driver handler used in the kernel and privilege-escalation lesson: the version with missing
// validation and the fixed version. Both were compiled with gcc -Wall -Wextra -std=c11; see the lesson captions.
import { C } from './util.js';

export const DRV_VULN = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#define CAL_SLOTS 16u
#define LOG_SIZE  64u

enum { CMD_GET_LOG = 1, CMD_SET_CAL = 2, CMD_FACTORY_MODE = 3 };
enum { DRV_OK = 0, DRV_EINVAL = -1, DRV_EFAULT = -2, DRV_EPERM = -3, DRV_ENOTTY = -4 };

struct caller  { bool is_admin; };      /* what the kernel knows about the calling process */

struct cal_req { uint32_t first; uint32_t count; uint16_t value[CAL_SLOTS]; };
struct log_req { int32_t len; uint8_t out[LOG_SIZE]; };

struct sensor_dev {
    uint16_t cal[CAL_SLOTS];            /* calibration table */
    bool     factory_mode;              /* unlocks raw register access elsewhere in the driver */
    uint8_t  log[LOG_SIZE];             /* recent events */
    uint8_t  link_key[16];              /* key the driver uses to authenticate the sensor */
};

/* Stand-ins for the kernel's copy-from-user and copy-to-user helpers.
 * They return 0 on success, as the real ones return the number of bytes NOT copied. */
static int user_copy_in(void *dst, const void *usrc, size_t n)  { memcpy(dst, usrc, n); return 0; }
static int user_copy_out(void *udst, const void *src, size_t n) { memcpy(udst, src, n); return 0; }

int sensor_ioctl(struct sensor_dev *d, const struct caller *who, unsigned cmd, void *uarg)
{
    (void)who;

    switch (cmd) {
    case CMD_SET_CAL: {
        struct cal_req req;

        user_copy_in(&req, uarg, sizeof req);
        for (uint32_t i = 0; i < req.count; i++) {
            d->cal[req.first + i] = req.value[i];
        }
        return DRV_OK;
    }
    case CMD_GET_LOG: {
        struct log_req *ureq = uarg;
        int32_t len;

        user_copy_in(&len, &ureq->len, sizeof len);
        if (len > (int32_t)LOG_SIZE) {
            return DRV_EINVAL;
        }
        user_copy_out(ureq->out, d->log, (size_t)len);
        return DRV_OK;
    }
    case CMD_FACTORY_MODE:
        d->factory_mode = true;
        return DRV_OK;
    default:
        return DRV_ENOTTY;
    }
}
`;

export const DRV_FIXED = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#define CAL_SLOTS 16u
#define LOG_SIZE  64u

enum { CMD_GET_LOG = 1, CMD_SET_CAL = 2, CMD_FACTORY_MODE = 3 };
enum { DRV_OK = 0, DRV_EINVAL = -1, DRV_EFAULT = -2, DRV_EPERM = -3, DRV_ENOTTY = -4 };

struct caller  { bool is_admin; };

struct cal_req { uint32_t first; uint32_t count; uint16_t value[CAL_SLOTS]; };
struct log_req { uint32_t len; uint8_t out[LOG_SIZE]; };

struct sensor_dev {
    uint16_t cal[CAL_SLOTS];
    bool     factory_mode;
    uint8_t  log[LOG_SIZE];
    uint8_t  link_key[16];
};

static int user_copy_in(void *dst, const void *usrc, size_t n)  { memcpy(dst, usrc, n); return 0; }
static int user_copy_out(void *udst, const void *src, size_t n) { memcpy(udst, src, n); return 0; }

int sensor_ioctl(struct sensor_dev *d, const struct caller *who, unsigned cmd, void *uarg)
{
    switch (cmd) {
    case CMD_SET_CAL: {
        struct cal_req req;                         /* one private copy; never re-read uarg */

        if (!who->is_admin) {
            return DRV_EPERM;
        }
        if (user_copy_in(&req, uarg, sizeof req) != 0) {
            return DRV_EFAULT;
        }
        if (req.first >= CAL_SLOTS || req.count == 0u || req.count > CAL_SLOTS - req.first) {
            return DRV_EINVAL;
        }
        for (uint32_t i = 0; i < req.count; i++) {
            d->cal[req.first + i] = req.value[i];
        }
        return DRV_OK;
    }
    case CMD_GET_LOG: {
        struct log_req *ureq = uarg;
        uint32_t len;

        if (user_copy_in(&len, &ureq->len, sizeof len) != 0) {
            return DRV_EFAULT;
        }
        if (len == 0u || len > LOG_SIZE) {
            return DRV_EINVAL;
        }
        if (user_copy_out(ureq->out, d->log, len) != 0) {
            return DRV_EFAULT;
        }
        return DRV_OK;
    }
    case CMD_FACTORY_MODE:
        return DRV_EPERM;                           /* not reachable from user space in a release build */
    default:
        return DRV_ENOTTY;
    }
}
`;
