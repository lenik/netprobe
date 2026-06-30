/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "proxies.h"

#include "probes.h"

#include <cjson/cJSON.h>
#include <dirent.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>

static const char *env_proxy_vars[] = {
    "HTTP_PROXY",  "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY",
    "http_proxy",  "https_proxy", "all_proxy", "no_proxy",
};

static const int common_proxy_ports[] = {
    1080, 1086, 1087, 10808, 7890, 7891, 7892, 8080, 8118, 8123, 8888, 9090,
};

static const char *proxy_process_names[] = {
    "shadowsocks", "ss-local", "v2ray", "xray", "clash", "sing-box",
    "ngrok",       "frp",        "cloudflared", "tailscale", "zerotier",
};

static void add_env_proxies(cJSON *arr) {
    for (size_t i = 0; i < sizeof env_proxy_vars / sizeof env_proxy_vars[0]; i++) {
        const char *val = getenv(env_proxy_vars[i]);
        if (!val || !val[0]) {
            continue;
        }
        cJSON *obj = cJSON_CreateObject();
        cJSON_AddStringToObject(obj, "type", "env");
        cJSON_AddStringToObject(obj, "name", env_proxy_vars[i]);
        cJSON_AddStringToObject(obj, "value", val);
        cJSON_AddItemToArray(arr, obj);
    }
}

static void scan_local_ports(cJSON *arr) {
    for (size_t i = 0; i < sizeof common_proxy_ports / sizeof common_proxy_ports[0]; i++) {
        int port = common_proxy_ports[i];
        np_probe_result_t pr = np_tcp_probe("127.0.0.1", port, 500);
        if (pr.status == NP_STATUS_OK || pr.status == NP_STATUS_REFUSED) {
            cJSON *obj = cJSON_CreateObject();
            cJSON_AddStringToObject(obj, "type", "local_port");
            cJSON_AddNumberToObject(obj, "port", port);
            cJSON_AddStringToObject(obj, "status", np_status_str(pr.status));
            cJSON_AddItemToArray(arr, obj);
        }
    }
}

static void scan_processes(cJSON *arr) {
    DIR *proc = opendir("/proc");
    if (!proc) {
        return;
    }
    struct dirent *de;
    while ((de = readdir(proc)) != NULL) {
        if (de->d_name[0] < '1' || de->d_name[0] > '9') {
            continue;
        }
        char commpath[512];
        snprintf(commpath, sizeof commpath, "/proc/%s/comm", de->d_name);
        FILE *f = fopen(commpath, "r");
        if (!f) {
            continue;
        }
        char comm[256] = {0};
        if (!fgets(comm, sizeof comm, f)) {
            fclose(f);
            continue;
        }
        fclose(f);
        size_t len = strlen(comm);
        if (len > 0 && comm[len - 1] == '\n') {
            comm[len - 1] = '\0';
        }
        for (size_t i = 0; i < sizeof proxy_process_names / sizeof proxy_process_names[0]; i++) {
            if (strcasecmp(comm, proxy_process_names[i]) == 0 ||
                strcasestr(comm, proxy_process_names[i]) != NULL) {
                cJSON *obj = cJSON_CreateObject();
                cJSON_AddStringToObject(obj, "type", "process");
                cJSON_AddNumberToObject(obj, "pid", atoi(de->d_name));
                cJSON_AddStringToObject(obj, "name", comm);
                cJSON_AddItemToArray(arr, obj);
                break;
            }
        }
    }
    closedir(proc);
}

cJSON *np_collect_proxies(void) {
    cJSON *obj = cJSON_CreateObject();
    if (!obj) {
        return NULL;
    }
    cJSON *env = cJSON_CreateArray();
    cJSON *ports = cJSON_CreateArray();
    cJSON *procs = cJSON_CreateArray();
    add_env_proxies(env);
    scan_local_ports(ports);
    scan_processes(procs);
    cJSON_AddItemToObject(obj, "env", env);
    cJSON_AddItemToObject(obj, "local_ports", ports);
    cJSON_AddItemToObject(obj, "processes", procs);
    cJSON_AddBoolToObject(obj, "detected",
                          cJSON_GetArraySize(env) > 0 || cJSON_GetArraySize(ports) > 0 ||
                              cJSON_GetArraySize(procs) > 0);
    return obj;
}
