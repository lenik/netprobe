/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "reachability.h"

#include "json_util.h"
#include "probes.h"
#include "util.h"

#include <cjson/cJSON.h>
#include <stdio.h>
#include <string.h>

static const char *reach_targets[] = {
    "baidu.com", "163.com", "aliyun.com", "google.com", "youtube.com", "github.com", "aws.amazon.com",
};

static cJSON *probe_json(const char *name, np_probe_result_t pr) {
    return np_json_probe_result(name, pr.status, pr.latency_ms, pr.detail[0] ? pr.detail : NULL);
}

static cJSON *target_row(const char *target, int timeout_ms) {
    cJSON *row = cJSON_CreateObject();
    cJSON_AddStringToObject(row, "target", target);

    cJSON *probes = cJSON_CreateArray();

    np_probe_result_t dns = np_udp_dns_probe("1.1.1.1", target, timeout_ms);
    cJSON_AddItemToArray(probes, probe_json("dns", dns));
    cJSON_AddItemToObject(row, "dns", probe_json("dns", dns));

    np_probe_result_t icmp = np_icmp_probe(target, timeout_ms);
    cJSON_AddItemToArray(probes, probe_json("icmp", icmp));
    cJSON_AddItemToObject(row, "icmp", probe_json("icmp", icmp));

    np_probe_result_t tcp80 = np_tcp_probe(target, 80, timeout_ms);
    cJSON_AddItemToArray(probes, probe_json("tcp_80", tcp80));
    cJSON_AddItemToObject(row, "tcp_80", probe_json("tcp_80", tcp80));

    np_probe_result_t tcp443 = np_tcp_probe(target, 443, timeout_ms);
    cJSON_AddItemToArray(probes, probe_json("tcp_443", tcp443));
    cJSON_AddItemToObject(row, "tcp_443", probe_json("tcp_443", tcp443));

    char url_http[512], url_https[512];
    snprintf(url_http, sizeof url_http, "http://%s/", target);
    snprintf(url_https, sizeof url_https, "https://%s/", target);

    np_probe_result_t http = np_http_probe(url_http, timeout_ms, 0);
    cJSON_AddItemToArray(probes, probe_json("http", http));
    cJSON_AddItemToObject(row, "http", probe_json("http", http));

    np_probe_result_t https = np_http_probe(url_https, timeout_ms, 1);
    cJSON_AddItemToArray(probes, probe_json("https", https));
    cJSON_AddItemToObject(row, "https", probe_json("https", https));

    cJSON_AddItemToObject(row, "probes", probes);
    return row;
}

static const char *classify_target(const char *target) {
    if (strstr(target, "baidu") || strstr(target, "163") || strstr(target, "aliyun")) {
        return "domestic";
    }
    return "global";
}

cJSON *np_run_reachability(int timeout_ms, int concurrency) {
    (void)concurrency;
    if (timeout_ms <= 0) {
        timeout_ms = NP_DEFAULT_TIMEOUT_MS;
    }

    cJSON *result = cJSON_CreateObject();
    cJSON *matrix = cJSON_CreateArray();
    int domestic_ok = 0, domestic_total = 0;
    int global_ok = 0, global_total = 0;

    int n = (int)(sizeof reach_targets / sizeof reach_targets[0]);
    for (int i = 0; i < n; i++) {
        cJSON *row = target_row(reach_targets[i], timeout_ms);
        cJSON_AddItemToArray(matrix, row);

        const char *cls = classify_target(reach_targets[i]);
        cJSON *https = cJSON_GetObjectItem(row, "https");
        cJSON *st = https ? cJSON_GetObjectItem(https, "status") : NULL;
        int ok = cJSON_IsString(st) && strcmp(st->valuestring, "ok") == 0;
        if (strcmp(cls, "domestic") == 0) {
            domestic_total++;
            if (ok) {
                domestic_ok++;
            }
        } else {
            global_total++;
            if (ok) {
                global_ok++;
            }
        }
    }

    cJSON_AddItemToObject(result, "matrix", matrix);
    cJSON *summary = cJSON_CreateObject();
    cJSON_AddStringToObject(summary, "domestic_reachability",
                            domestic_ok > 0 ? "ok" : "failed");
    cJSON_AddStringToObject(summary, "global_reachability", global_ok > 0 ? "ok" : "failed");
    cJSON_AddNumberToObject(summary, "domestic_ok", domestic_ok);
    cJSON_AddNumberToObject(summary, "domestic_total", domestic_total);
    cJSON_AddNumberToObject(summary, "global_ok", global_ok);
    cJSON_AddNumberToObject(summary, "global_total", global_total);
    cJSON_AddItemToObject(result, "summary", summary);
    return result;
}
