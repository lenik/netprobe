/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _POSIX_C_SOURCE 200809L

#include "config.h"
#include "i18n.h"
#include "lib.h"

#include <cjson/cJSON.h>
#include <curl/curl.h>
#include <getopt.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void usage(FILE *out) {
    fprintf(out, "%s",
            _("Usage: netprobe <command> [options]\n"
              "\n"
              "Commands:\n"
              "  serve [--host HOST] [--port PORT] [--token TOKEN]\n"
              "  check [--json]\n"
              "  dns <domain>...\n"
              "  ports\n"
              "  gateway\n"
              "\n"
              "Options:\n"
              "  -h, --help       Show help\n"
              "      --version    Show version\n"));
}

static int cmd_serve(int argc, char **argv) {
    const char *host = NP_DEFAULT_HOST;
    int port = NP_DEFAULT_PORT;
    const char *token = NULL;

    static const struct option opts[] = {
        {"host", required_argument, NULL, 'H'},
        {"port", required_argument, NULL, 'p'},
        {"token", required_argument, NULL, 't'},
        {NULL, 0, NULL, 0},
    };

    optind = 1;
    int c;
    while ((c = getopt_long(argc, argv, "H:p:t:", opts, NULL)) != -1) {
        switch (c) {
        case 'H':
            host = optarg;
            break;
        case 'p':
            port = atoi(optarg);
            break;
        case 't':
            token = optarg;
            break;
        default:
            return 1;
        }
    }

    return np_server_run(host, port, token);
}

static void print_json(cJSON *j) {
    char *s = cJSON_Print(j);
    if (s) {
        printf("%s\n", s);
        free(s);
    }
}

static int cmd_check(int argc, char **argv) {
    int json_out = 0;
    optind = 1;
    static const struct option opts[] = {
        {"json", no_argument, NULL, 'j'},
        {NULL, 0, NULL, 0},
    };
    int c;
    while ((c = getopt_long(argc, argv, "j", opts, NULL)) != -1) {
        if (c == 'j') {
            json_out = 1;
        }
    }

    cJSON *result = cJSON_CreateObject();
    cJSON_AddItemToObject(result, "health", np_collect_health());
    cJSON_AddItemToObject(result, "host", np_collect_host());
    cJSON *ifaces = np_collect_interfaces();
    cJSON *routes = np_collect_routes();
    cJSON_AddItemToObject(result, "interfaces", ifaces);
    cJSON_AddItemToObject(result, "routes", routes);
    cJSON_AddItemToObject(result, "resolvers", np_collect_resolvers(NULL));
    cJSON_AddItemToObject(result, "proxies", np_collect_proxies());
    cJSON_AddItemToObject(result, "ports", np_collect_ports());

    cJSON *summary = cJSON_CreateObject();
    cJSON_AddStringToObject(summary, "local_network",
                            np_default_interface(ifaces) ? "ok" : "unknown");
    cJSON_AddStringToObject(summary, "gateway",
                            np_default_gateway(routes) ? "ok" : "unknown");
    cJSON_AddStringToObject(summary, "overall", "completed");
    cJSON_AddItemToObject(result, "summary", summary);

    if (json_out) {
        print_json(result);
    } else {
        cJSON *host = cJSON_GetObjectItem(result, "host");
        cJSON *hn = host ? cJSON_GetObjectItem(host, "hostname") : NULL;
        printf(_("Host: %s\n"), cJSON_IsString(hn) ? hn->valuestring : "?");
        printf(_("Default interface: %s\n"),
               np_default_interface(ifaces) ?: _("none"));
        printf(_("Default gateway: %s\n"),
               np_default_gateway(routes) ?: _("none"));
        printf("%s", _("Status: ok\n"));
    }
    cJSON_Delete(result);
    return 0;
}

static int cmd_dns(int argc, char **argv) {
    if (optind >= argc) {
        fprintf(stderr, "%s", _("netprobe dns: missing domain(s)\n"));
        return 1;
    }

    cJSON *arr = cJSON_CreateArray();
    for (int i = optind; i < argc; i++) {
        cJSON *row = cJSON_CreateObject();
        cJSON_AddStringToObject(row, "domain", argv[i]);
        np_probe_result_t pr = np_udp_dns_probe("1.1.1.1", argv[i], NP_DEFAULT_TIMEOUT_MS);
        cJSON_AddStringToObject(row, "status", np_status_str(pr.status));
        cJSON_AddNumberToObject(row, "latency_ms", (double)pr.latency_ms);
        cJSON *addrs = cJSON_CreateArray();
        for (int j = 0; j < pr.address_count; j++) {
            cJSON_AddItemToArray(addrs, cJSON_CreateString(pr.addresses[j]));
        }
        cJSON_AddItemToObject(row, "addresses", addrs);
        cJSON_AddItemToArray(arr, row);
    }
    print_json(arr);
    cJSON_Delete(arr);
    return 0;
}

static int cmd_ports(int argc, char **argv) {
    (void)argc;
    (void)argv;
    cJSON *ports = np_collect_ports();
    print_json(ports);
    cJSON_Delete(ports);
    return 0;
}

static int cmd_gateway(int argc, char **argv) {
    (void)argc;
    (void)argv;
    cJSON *gw = np_run_gateway_diagnostics(NP_DEFAULT_TIMEOUT_MS);
    print_json(gw);
    cJSON_Delete(gw);
    return 0;
}

int main(int argc, char **argv) {
    np_init_i18n();
    curl_global_init(CURL_GLOBAL_DEFAULT);

    if (argc < 2) {
        usage(stderr);
        curl_global_cleanup();
        return 1;
    }

    if (strcmp(argv[1], "-h") == 0 || strcmp(argv[1], "--help") == 0) {
        usage(stdout);
        curl_global_cleanup();
        return 0;
    }
    if (strcmp(argv[1], "--version") == 0) {
        printf(_("netprobe %s\n"), PROJECT_VERSION);
        curl_global_cleanup();
        return 0;
    }

    int rc = 1;
    if (strcmp(argv[1], "serve") == 0) {
        rc = cmd_serve(argc - 1, argv + 1);
    } else if (strcmp(argv[1], "check") == 0) {
        rc = cmd_check(argc - 1, argv + 1);
    } else if (strcmp(argv[1], "dns") == 0) {
        optind = 2;
        rc = cmd_dns(argc, argv);
    } else if (strcmp(argv[1], "ports") == 0) {
        rc = cmd_ports(argc - 1, argv + 1);
    } else if (strcmp(argv[1], "gateway") == 0) {
        rc = cmd_gateway(argc - 1, argv + 1);
    } else {
        fprintf(stderr, _("netprobe: unknown command '%s'\n"), argv[1]);
        usage(stderr);
        rc = 1;
    }

    curl_global_cleanup();
    return rc;
}
