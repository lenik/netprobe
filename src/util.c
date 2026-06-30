/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "util.h"

#include <arpa/inet.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

void np_uuid(char *out, size_t out_len) {
    static int seeded;
    if (!seeded) {
        srand((unsigned)(time(NULL) ^ getpid()));
        seeded = 1;
    }
    if (out_len < 37) {
        if (out_len > 0) {
            out[0] = '\0';
        }
        return;
    }
    snprintf(out, out_len,
             "%08x-%04x-%04x-%04x-%012llx",
             (unsigned)rand(), (unsigned)(rand() & 0xffff),
             (unsigned)(0x4000 | (rand() & 0x0fff)),
             (unsigned)(0x8000 | (rand() & 0x3fff)),
             (unsigned long long)((((unsigned long long)rand()) << 32) | rand()));
}

int64_t np_now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_REALTIME, &ts);
    return (int64_t)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

void np_iso8601(time_t t, char *buf, size_t buflen) {
    struct tm tm;
    gmtime_r(&t, &tm);
    strftime(buf, buflen, "%Y-%m-%dT%H:%M:%SZ", &tm);
}

char *np_strdup(const char *s) {
    if (!s) {
        return NULL;
    }
    size_t n = strlen(s) + 1;
    char *p = malloc(n);
    if (p) {
        memcpy(p, s, n);
    }
    return p;
}

int np_parse_hex_ip(const char *hex, int is_ipv6, char *out, size_t out_len) {
    if (!hex || !out || out_len == 0) {
        return -1;
    }
    if (!is_ipv6) {
        unsigned int a, b, c, d;
        if (sscanf(hex, "%8x", &a) != 1) {
            return -1;
        }
        b = (a >> 8) & 0xff;
        c = (a >> 16) & 0xff;
        d = (a >> 24) & 0xff;
        snprintf(out, out_len, "%u.%u.%u.%u", a & 0xff, b, c, d);
        return 0;
    }
    /* IPv6: 32 hex chars, little-endian per 32-bit word */
    unsigned int words[4];
    if (sscanf(hex, "%8x%8x%8x%8x", &words[0], &words[1], &words[2], &words[3]) != 4) {
        return -1;
    }
    uint8_t bytes[16];
    for (int i = 0; i < 4; i++) {
        bytes[i * 4 + 0] = (words[i] >> 0) & 0xff;
        bytes[i * 4 + 1] = (words[i] >> 8) & 0xff;
        bytes[i * 4 + 2] = (words[i] >> 16) & 0xff;
        bytes[i * 4 + 3] = (words[i] >> 24) & 0xff;
    }
    char tmp[INET6_ADDRSTRLEN];
    if (!inet_ntop(AF_INET6, bytes, tmp, sizeof tmp)) {
        return -1;
    }
    snprintf(out, out_len, "%s", tmp);
    return 0;
}

int np_is_loopback_host(const char *host) {
    if (!host) {
        return 1;
    }
    if (strcmp(host, "127.0.0.1") == 0 || strcmp(host, "localhost") == 0 ||
        strcmp(host, "::1") == 0) {
        return 1;
    }
    return 0;
}
