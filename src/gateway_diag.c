/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "gateway_diag.h"

#include "interfaces.h"
#include "json_util.h"
#include "probes.h"
#include "util.h"

#include <cjson/cJSON.h>
#include <string.h>

static cJSON *gateway_probes(const char *gw, int timeout_ms) {
    cJSON *arr = cJSON_CreateArray();
    np_probe_result_t icmp = np_icmp_probe(gw, timeout_ms);
    cJSON_AddItemToArray(arr, np_json_probe_result("icmp", icmp.status, icmp.latency_ms, NULL));

    np_probe_result_t dns = np_udp_dns_probe(gw, "google.com", timeout_ms);
    cJSON_AddItemToArray(arr, np_json_probe_result("dns_udp_53", dns.status, dns.latency_ms, NULL));

    np_probe_result_t tcp22 = np_tcp_probe(gw, 22, timeout_ms);
    cJSON_AddItemToArray(arr, np_json_probe_result("tcp_22", tcp22.status, tcp22.latency_ms, NULL));

    np_probe_result_t tcp80 = np_tcp_probe(gw, 80, timeout_ms);
    cJSON_AddItemToArray(arr, np_json_probe_result("tcp_80", tcp80.status, tcp80.latency_ms, NULL));

    np_probe_result_t tcp443 = np_tcp_probe(gw, 443, timeout_ms);
    cJSON_AddItemToArray(arr,
                         np_json_probe_result("tcp_443", tcp443.status, tcp443.latency_ms, NULL));
    return arr;
}

cJSON *np_run_gateway_diagnostics(int timeout_ms) {
    if (timeout_ms <= 0) {
        timeout_ms = NP_DEFAULT_TIMEOUT_MS;
    }

    cJSON *result = cJSON_CreateObject();
    cJSON *gateways = cJSON_CreateArray();
    cJSON *routes = np_collect_routes();
    cJSON *r = NULL;

    cJSON_ArrayForEach(r, routes) {
        cJSON *gw_item = cJSON_GetObjectItem(r, "gateway");
        cJSON *iface_item = cJSON_GetObjectItem(r, "interface");
        if (!cJSON_IsString(gw_item) || !gw_item->valuestring[0] ||
            strcmp(gw_item->valuestring, "0.0.0.0") == 0) {
            continue;
        }

        cJSON *entry = cJSON_CreateObject();
        cJSON_AddStringToObject(entry, "gateway", gw_item->valuestring);
        if (cJSON_IsString(iface_item)) {
            cJSON_AddStringToObject(entry, "interface", iface_item->valuestring);
        }
        cJSON_AddItemToObject(entry, "probes",
                              gateway_probes(gw_item->valuestring, timeout_ms));
        cJSON_AddItemToArray(gateways, entry);
    }

    cJSON_AddItemToObject(result, "gateways", gateways);
    cJSON_Delete(routes);

    cJSON *summary = cJSON_CreateObject();
    cJSON_AddStringToObject(summary, "gateway",
                            cJSON_GetArraySize(gateways) > 0 ? "completed" : "unknown");
    cJSON_AddItemToObject(result, "summary", summary);
    return result;
}
