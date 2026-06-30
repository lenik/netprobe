/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "host.h"

#include "config.h"
#include "util.h"

#include <cjson/cJSON.h>
#include <stdio.h>
#include <string.h>
#include <sys/utsname.h>
#include <time.h>
#include <unistd.h>

cJSON *np_collect_health(void) {
    cJSON *obj = cJSON_CreateObject();
    if (!obj) {
        return NULL;
    }
    cJSON_AddStringToObject(obj, "status", "ok");
    cJSON_AddStringToObject(obj, "version", PROJECT_VERSION);
    char ts[32];
    np_iso8601(time(NULL), ts, sizeof ts);
    cJSON_AddStringToObject(obj, "timestamp", ts);
    return obj;
}

cJSON *np_collect_host(void) {
    struct utsname uts;
    char hostname[256] = {0};
    cJSON *obj = cJSON_CreateObject();
    if (!obj) {
        return NULL;
    }

    if (gethostname(hostname, sizeof hostname - 1) != 0) {
        snprintf(hostname, sizeof hostname, "unknown");
    }
    cJSON_AddStringToObject(obj, "hostname", hostname);

    if (uname(&uts) == 0) {
        cJSON_AddStringToObject(obj, "os", uts.sysname);
        cJSON_AddStringToObject(obj, "kernel", uts.release);
        cJSON_AddStringToObject(obj, "arch", uts.machine);
    }

    cJSON_AddStringToObject(obj, "agent", "netprobe");
    cJSON_AddStringToObject(obj, "version", PROJECT_VERSION);
    return obj;
}
