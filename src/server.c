/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "server.h"

#include "i18n.h"
#include "host.h"
#include "interfaces.h"
#include "ports.h"
#include "proxies.h"
#include "tasks.h"
#include "util.h"

#include <cjson/cJSON.h>
#include <civetweb.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char token[128];
    int require_auth;
} server_ctx_t;

static int check_auth(server_ctx_t *ctx, struct mg_connection *conn) {
    if (!ctx->require_auth) {
        return 1;
    }
    const struct mg_request_info *ri = mg_get_request_info(conn);
    const char *auth = mg_get_header(conn, "Authorization");
    if (auth && strncmp(auth, "Bearer ", 7) == 0) {
        auth += 7;
    } else if (ri) {
        auth = NULL;
        for (int i = 0; i < ri->num_headers; i++) {
            if (strcasecmp(ri->http_headers[i].name, "X-Netprobe-Token") == 0) {
                auth = ri->http_headers[i].value;
                break;
            }
        }
    }
    if (!auth || !ctx->token[0] || strcmp(auth, ctx->token) != 0) {
        return 0;
    }
    return 1;
}

static void send_json(struct mg_connection *conn, int status, cJSON *json) {
    char *body = cJSON_PrintUnformatted(json);
    if (!body) {
        mg_printf(conn,
                  "HTTP/1.1 500 Internal Server Error\r\n"
                  "Content-Type: application/json\r\n"
                  "Connection: close\r\n\r\n"
                  "{\"error\":\"json encode failed\"}");
        return;
    }
    mg_printf(conn,
              "HTTP/1.1 %d %s\r\n"
              "Content-Type: application/json\r\n"
              "Access-Control-Allow-Origin: *\r\n"
              "Content-Length: %zu\r\n"
              "Connection: close\r\n\r\n%s",
              status, status == 200 ? "OK" : "Error", strlen(body), body);
    free(body);
}

static void send_error(struct mg_connection *conn, int status, const char *msg) {
    cJSON *obj = cJSON_CreateObject();
    cJSON_AddStringToObject(obj, "error", msg ? msg : "error");
    send_json(conn, status, obj);
    cJSON_Delete(obj);
}

static int handle_api(struct mg_connection *conn, void *cbdata) {
    server_ctx_t *ctx = cbdata;
    const struct mg_request_info *ri = mg_get_request_info(conn);

    if (!check_auth(ctx, conn)) {
        send_error(conn, 401, "unauthorized");
        return 200;
    }

    const char *uri = ri->request_uri ? ri->request_uri : "";

    if (strcmp(uri, "/api/v1/health") == 0 && strcmp(ri->request_method, "GET") == 0) {
        cJSON *j = np_collect_health();
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }
    if (strcmp(uri, "/api/v1/host") == 0 && strcmp(ri->request_method, "GET") == 0) {
        cJSON *j = np_collect_host();
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }
    if (strcmp(uri, "/api/v1/interfaces") == 0 && strcmp(ri->request_method, "GET") == 0) {
        cJSON *j = np_collect_interfaces();
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }
    if (strcmp(uri, "/api/v1/routes") == 0 && strcmp(ri->request_method, "GET") == 0) {
        cJSON *j = np_collect_routes();
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }
    if (strcmp(uri, "/api/v1/ports") == 0 && strcmp(ri->request_method, "GET") == 0) {
        cJSON *j = np_collect_ports();
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }
    if (strcmp(uri, "/api/v1/proxies") == 0 && strcmp(ri->request_method, "GET") == 0) {
        cJSON *j = np_collect_proxies();
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }

    if (strcmp(uri, "/api/v1/diagnostics") == 0 && strcmp(ri->request_method, "POST") == 0) {
        char body[4096] = {0};
        int len = mg_read(conn, body, sizeof body - 1);
        if (len < 0) {
            len = 0;
        }
        body[len] = '\0';
        cJSON *req = cJSON_Parse(body[0] ? body : "{}");
        const char *type = "quick";
        if (req) {
            cJSON *t = cJSON_GetObjectItem(req, "type");
            if (cJSON_IsString(t)) {
                type = t->valuestring;
            }
        }
        const np_task_t *task = np_task_create(type, req);
        if (!task) {
            send_error(conn, 503, "task queue full");
            if (req) {
                cJSON_Delete(req);
            }
            return 200;
        }
        cJSON *resp = np_task_to_json(task);
        send_json(conn, 202, resp);
        cJSON_Delete(resp);
        if (req) {
            cJSON_Delete(req);
        }
        return 200;
    }

    if (strncmp(uri, "/api/v1/diagnostics/", 20) == 0) {
        const char *rest = uri + 20;
        char id[37] = {0};
        const char *suffix = strstr(rest, "/results");
        size_t idlen = suffix ? (size_t)(suffix - rest) : strlen(rest);
        if (idlen >= sizeof id) {
            send_error(conn, 400, "invalid id");
            return 200;
        }
        memcpy(id, rest, idlen);
        id[idlen] = '\0';

        const np_task_t *task = np_task_get(id);
        if (!task) {
            send_error(conn, 404, "not found");
            return 200;
        }

        if (suffix && strcmp(suffix, "/results") == 0) {
            if (!task->results) {
                cJSON *empty = cJSON_CreateObject();
                cJSON_AddStringToObject(empty, "status", "pending");
                send_json(conn, 200, empty);
                cJSON_Delete(empty);
            } else {
                send_json(conn, 200, task->results);
            }
            return 200;
        }

        cJSON *j = np_task_to_json(task);
        send_json(conn, 200, j);
        cJSON_Delete(j);
        return 200;
    }

    send_error(conn, 404, "not found");
    return 200;
}

int np_server_run(const char *host, int port, const char *token) {
    server_ctx_t ctx = {0};
    if (token && token[0]) {
        snprintf(ctx.token, sizeof ctx.token, "%s", token);
    } else {
        const char *env = getenv("NETPROBE_TOKEN");
        if (env) {
            snprintf(ctx.token, sizeof ctx.token, "%s", env);
        }
    }
    ctx.require_auth =
        strcmp(host, "0.0.0.0") == 0 || (host != NULL && !np_is_loopback_host(host));

    np_tasks_init(4);

    char listen_addr[128];
    snprintf(listen_addr, sizeof listen_addr, "%s:%d", host, port);

    const char *options[] = {
        "listening_ports", listen_addr,
        "num_threads", "4",
        NULL,
    };

    mg_init_library(MG_FEATURES_DEFAULT);

    struct mg_context *mg = mg_start(NULL, &ctx, options);
    if (!mg) {
        mg_exit_library();
        np_tasks_shutdown();
        fprintf(stderr, _("netprobe: failed to start HTTP server on %s:%d\n"), host, port);
        return 1;
    }

    mg_set_request_handler(mg, "/api/v1/*", handle_api, &ctx);

    fprintf(stderr, _("netprobe: listening on %s:%d%s\n"), host, port,
            ctx.require_auth ? _(" (token required)") : "");

    for (;;) {
        sleep(3600);
    }

    mg_stop(mg);
    mg_exit_library();
    np_tasks_shutdown();
    return 0;
}
