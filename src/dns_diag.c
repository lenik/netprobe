/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "dns_diag.h"

#include "interfaces.h"
#include "json_util.h"
#include "probes.h"
#include "util.h"

#include <cjson/cJSON.h>
#include <string.h>

static const char *default_domains[] = {
    "baidu.com",      "www.baidu.com", "bing.com",        "google.com",
    "www.google.com", "youtube.com",   "www.youtube.com", "163.com",
    "aliyun.com",     "aws.amazon.com", "github.com",
};

static const char *resolvers_public[] = {"1.1.1.1", "8.8.8.8"};

static const char *compute_verdict(const char *system_addrs, const char *doh_addrs,
                                   np_status_t system_st, np_status_t doh_st) {
    if (system_st != NP_STATUS_OK && system_st != NP_STATUS_DNS_ERROR) {
        return "blocked";
    }
    if (system_st == NP_STATUS_DNS_ERROR) {
        return "blocked";
    }
    if (doh_st == NP_STATUS_OK && system_addrs && doh_addrs && system_addrs[0] && doh_addrs[0]) {
        if (strcmp(system_addrs, doh_addrs) != 0) {
            return "possibly_polluted";
        }
        return "clean";
    }
    if (system_st == NP_STATUS_OK) {
        return "unknown";
    }
    return "inconsistent";
}

static cJSON *dns_cell(const char *resolver, const char *domain, int timeout_ms) {
    np_probe_result_t pr = np_udp_dns_probe(resolver, domain, timeout_ms);
    cJSON *cell = cJSON_CreateObject();
    cJSON_AddStringToObject(cell, "status", np_status_str(pr.status));
    cJSON_AddNumberToObject(cell, "latency_ms", (double)pr.latency_ms);
    cJSON *addrs = cJSON_CreateArray();
    for (int i = 0; i < pr.address_count; i++) {
        cJSON_AddItemToArray(addrs, cJSON_CreateString(pr.addresses[i]));
    }
    cJSON_AddItemToObject(cell, "addresses", addrs);
    if (pr.detail[0]) {
        cJSON_AddStringToObject(cell, "detail", pr.detail);
    }
    return cell;
}

static const char *addrs_to_str(np_probe_result_t *pr) {
    static char buf[512];
    buf[0] = '\0';
    for (int i = 0; i < pr->address_count; i++) {
        if (i > 0) {
            strncat(buf, ",", sizeof buf - strlen(buf) - 1);
        }
        strncat(buf, pr->addresses[i], sizeof buf - strlen(buf) - 1);
    }
    return buf;
}

cJSON *np_run_dns_diagnostics(void) {
    cJSON *result = cJSON_CreateObject();
    cJSON *matrix = cJSON_CreateArray();
    cJSON *resolvers = np_collect_resolvers(NULL);
    const char *system_resolver = "127.0.0.53";
    if (cJSON_GetArraySize(resolvers) > 0) {
        cJSON *first = cJSON_GetArrayItem(resolvers, 0);
        if (cJSON_IsString(first)) {
            system_resolver = first->valuestring;
        }
    }

    cJSON *routes = np_collect_routes();
    const char *gw = np_default_gateway(routes);
    char gw_resolver[64] = {0};
    if (gw) {
        snprintf(gw_resolver, sizeof gw_resolver, "%s", gw);
    }

    int domain_count = (int)(sizeof default_domains / sizeof default_domains[0]);
    for (int d = 0; d < domain_count; d++) {
        const char *domain = default_domains[d];
        cJSON *row = cJSON_CreateObject();
        cJSON_AddStringToObject(row, "domain", domain);

        cJSON *system = dns_cell(system_resolver, domain, NP_DEFAULT_TIMEOUT_MS);
        cJSON_AddItemToObject(row, "system_dns", system);

        if (gw_resolver[0]) {
            cJSON_AddItemToObject(row, "gateway_dns", dns_cell(gw_resolver, domain, NP_DEFAULT_TIMEOUT_MS));
        }

        for (size_t r = 0; r < sizeof resolvers_public / sizeof resolvers_public[0]; r++) {
            char key[32];
            snprintf(key, sizeof key, "resolver_%s", resolvers_public[r]);
            cJSON_AddItemToObject(row, key, dns_cell(resolvers_public[r], domain, NP_DEFAULT_TIMEOUT_MS));
        }

        np_probe_result_t doh_pr = np_doh_query(domain, NP_DEFAULT_TIMEOUT_MS);
        cJSON *doh = cJSON_CreateObject();
        cJSON_AddStringToObject(doh, "status", np_status_str(doh_pr.status));
        cJSON_AddNumberToObject(doh, "latency_ms", (double)doh_pr.latency_ms);
        cJSON_AddStringToObject(doh, "provider", "cloudflare");
        cJSON_AddItemToObject(row, "doh_cloudflare", doh);

        np_probe_result_t sys_pr = np_udp_dns_probe(system_resolver, domain, NP_DEFAULT_TIMEOUT_MS);
        const char *verdict =
            compute_verdict(addrs_to_str(&sys_pr), "", sys_pr.status, doh_pr.status);
        cJSON_AddStringToObject(row, "verdict", verdict);

        cJSON *lat = cJSON_GetObjectItem(system, "latency_ms");
        if (cJSON_IsNumber(lat)) {
            cJSON_AddNumberToObject(row, "latency_ms", lat->valuedouble);
        }

        cJSON_AddItemToArray(matrix, row);
    }

    cJSON_AddItemToObject(result, "matrix", matrix);
    cJSON_AddItemToObject(result, "resolvers", resolvers);
    cJSON_Delete(routes);

    cJSON *summary = cJSON_CreateObject();
    cJSON_AddStringToObject(summary, "dns", "completed");
    cJSON_AddItemToObject(result, "summary", summary);
    return result;
}
