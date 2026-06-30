/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "tasks.h"

#include "dns_diag.h"
#include "gateway_diag.h"
#include "host.h"
#include "interfaces.h"
#include "ports.h"
#include "proxies.h"
#include "reachability.h"
#include "util.h"

#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

typedef struct {
    int id;
    char task_id[37];
} work_item_t;

static np_task_t tasks[NP_MAX_TASKS];
static size_t task_count = 0;
static pthread_mutex_t tasks_lock = PTHREAD_MUTEX_INITIALIZER;

static work_item_t *work_queue = NULL;
static size_t work_head = 0, work_tail = 0, work_cap = 0;
static pthread_mutex_t work_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t work_cond = PTHREAD_COND_INITIALIZER;
static int workers_running = 0;
static pthread_t *worker_threads = NULL;
static int worker_thread_count = 0;

static const char *state_str(np_task_state_t s) {
    switch (s) {
    case NP_TASK_PENDING:
        return "pending";
    case NP_TASK_RUNNING:
        return "running";
    case NP_TASK_COMPLETED:
        return "completed";
    case NP_TASK_FAILED:
        return "failed";
    default:
        return "unknown";
    }
}

static void work_enqueue(const char *task_id) {
    pthread_mutex_lock(&work_lock);
    if (work_tail >= work_cap) {
        size_t nc = work_cap ? work_cap * 2 : 16;
        work_queue = realloc(work_queue, nc * sizeof *work_queue);
        work_cap = nc;
    }
    snprintf(work_queue[work_tail].task_id, sizeof work_queue[work_tail].task_id, "%s", task_id);
    work_queue[work_tail].id = (int)work_tail;
    work_tail++;
    pthread_cond_signal(&work_cond);
    pthread_mutex_unlock(&work_lock);
}

static int work_dequeue(char *task_id, size_t len) {
    pthread_mutex_lock(&work_lock);
    while (work_head == work_tail && workers_running) {
        pthread_cond_wait(&work_cond, &work_lock);
    }
    if (work_head == work_tail) {
        pthread_mutex_unlock(&work_lock);
        return -1;
    }
    snprintf(task_id, len, "%s", work_queue[work_head].task_id);
    work_head++;
    pthread_mutex_unlock(&work_lock);
    return 0;
}

static np_task_t *find_task(const char *id) {
    for (size_t i = 0; i < task_count; i++) {
        if (strcmp(tasks[i].id, id) == 0) {
            return &tasks[i];
        }
    }
    return NULL;
}

static cJSON *run_quick_check(void) {
    cJSON *obj = cJSON_CreateObject();
    cJSON_AddItemToObject(obj, "health", np_collect_health());
    cJSON_AddItemToObject(obj, "host", np_collect_host());
    cJSON *ifaces = np_collect_interfaces();
    cJSON *routes = np_collect_routes();
    cJSON_AddItemToObject(obj, "interfaces", ifaces);
    cJSON_AddItemToObject(obj, "routes", routes);
    cJSON_AddItemToObject(obj, "resolvers", np_collect_resolvers(NULL));
    cJSON *proxies = np_collect_proxies();
    cJSON_AddItemToObject(obj, "proxies", proxies);

    cJSON *summary = cJSON_CreateObject();
    const char *gw = np_default_gateway(routes);
    const char *iface = np_default_interface(ifaces);
    cJSON_AddStringToObject(summary, "local_network", iface ? "ok" : "unknown");
    cJSON_AddStringToObject(summary, "gateway", gw ? "ok" : "unknown");
    cJSON_AddStringToObject(summary, "dns", "unknown");
    cJSON_AddStringToObject(summary, "proxy",
                            cJSON_IsTrue(cJSON_GetObjectItem(proxies, "detected")) ? "detected"
                                                                                   : "none");
    cJSON_AddStringToObject(summary, "overall", "completed");
    cJSON_AddItemToObject(obj, "summary", summary);
    return obj;
}

static cJSON *run_full_check(void) {
    cJSON *obj = run_quick_check();
    cJSON *dns = np_run_dns_diagnostics();
    cJSON *reach = np_run_reachability(NP_DEFAULT_TIMEOUT_MS, 4);
    cJSON *gw = np_run_gateway_diagnostics(NP_DEFAULT_TIMEOUT_MS);
    cJSON_AddItemToObject(obj, "dns", dns);
    cJSON_AddItemToObject(obj, "reachability", reach);
    cJSON_AddItemToObject(obj, "gateway_diag", gw);

    cJSON *summary = cJSON_GetObjectItem(obj, "summary");
    if (summary) {
        cJSON *ds = cJSON_GetObjectItem(dns, "summary");
        cJSON *rs = cJSON_GetObjectItem(reach, "summary");
        if (ds) {
            cJSON_AddStringToObject(summary, "dns", "completed");
        }
        if (rs) {
            cJSON *dr = cJSON_GetObjectItem(rs, "domestic_reachability");
            cJSON *gr = cJSON_GetObjectItem(rs, "global_reachability");
            if (cJSON_IsString(dr)) {
                cJSON_AddStringToObject(summary, "domestic_reachability", dr->valuestring);
            }
            if (cJSON_IsString(gr)) {
                cJSON_AddStringToObject(summary, "global_reachability", gr->valuestring);
            }
        }
    }
    return obj;
}

static cJSON *execute_task(const char *type, cJSON *params) {
    int timeout = NP_DEFAULT_TIMEOUT_MS;
    if (params) {
        cJSON *t = cJSON_GetObjectItem(params, "timeout_ms");
        if (cJSON_IsNumber(t)) {
            timeout = (int)t->valuedouble;
        }
    }

    if (strcmp(type, "quick") == 0) {
        return run_quick_check();
    }
    if (strcmp(type, "full") == 0) {
        return run_full_check();
    }
    if (strcmp(type, "dns") == 0) {
        return np_run_dns_diagnostics();
    }
    if (strcmp(type, "gateway") == 0) {
        return np_run_gateway_diagnostics(timeout);
    }
    if (strcmp(type, "reachability") == 0) {
        int conc = 4;
        if (params) {
            cJSON *c = cJSON_GetObjectItem(params, "concurrency");
            if (cJSON_IsNumber(c)) {
                conc = (int)c->valuedouble;
            }
        }
        return np_run_reachability(timeout, conc);
    }
    cJSON *err = cJSON_CreateObject();
    cJSON_AddStringToObject(err, "error", "unknown task type");
    return err;
}

static void *worker_main(void *arg) {
    (void)arg;
    char task_id[37];
    while (workers_running) {
        if (work_dequeue(task_id, sizeof task_id) != 0) {
            break;
        }

        pthread_mutex_lock(&tasks_lock);
        np_task_t *task = find_task(task_id);
        if (!task) {
            pthread_mutex_unlock(&tasks_lock);
            continue;
        }
        task->state = NP_TASK_RUNNING;
        task->progress = 10;
        task->updated_at = time(NULL);
        char type[32];
        snprintf(type, sizeof type, "%s", task->type);
        pthread_mutex_unlock(&tasks_lock);

        cJSON *result = execute_task(type, NULL);

        pthread_mutex_lock(&tasks_lock);
        task = find_task(task_id);
        if (task) {
            if (task->results) {
                cJSON_Delete(task->results);
            }
            task->results = result;
            cJSON *summary = cJSON_GetObjectItem(result, "summary");
            if (summary) {
                if (task->summary) {
                    cJSON_Delete(task->summary);
                }
                task->summary = cJSON_Duplicate(summary, 1);
            }
            task->progress = 100;
            task->state = cJSON_GetObjectItem(result, "error") ? NP_TASK_FAILED : NP_TASK_COMPLETED;
            task->updated_at = time(NULL);
        } else if (result) {
            cJSON_Delete(result);
        }
        pthread_mutex_unlock(&tasks_lock);
    }
    return NULL;
}

void np_tasks_init(int worker_count) {
    if (worker_count < 1) {
        worker_count = 2;
    }
    workers_running = 1;
    worker_threads = calloc((size_t)worker_count, sizeof *worker_threads);
    worker_thread_count = worker_count;
    for (int i = 0; i < worker_count; i++) {
        pthread_create(&worker_threads[i], NULL, worker_main, NULL);
    }
}

void np_tasks_shutdown(void) {
    workers_running = 0;
    pthread_mutex_lock(&work_lock);
    pthread_cond_broadcast(&work_cond);
    pthread_mutex_unlock(&work_lock);
    for (int i = 0; i < worker_thread_count; i++) {
        pthread_join(worker_threads[i], NULL);
    }
    free(worker_threads);
    worker_threads = NULL;
    free(work_queue);
    work_queue = NULL;
    work_cap = work_head = work_tail = 0;

    for (size_t i = 0; i < task_count; i++) {
        if (tasks[i].results) {
            cJSON_Delete(tasks[i].results);
        }
        if (tasks[i].summary) {
            cJSON_Delete(tasks[i].summary);
        }
    }
    task_count = 0;
}

const np_task_t *np_task_create(const char *type, cJSON *params) {
    (void)params;
    pthread_mutex_lock(&tasks_lock);
    if (task_count >= NP_MAX_TASKS) {
        pthread_mutex_unlock(&tasks_lock);
        return NULL;
    }
    np_task_t *task = &tasks[task_count++];
    memset(task, 0, sizeof *task);
    np_uuid(task->id, sizeof task->id);
    snprintf(task->type, sizeof task->type, "%s", type ? type : "quick");
    task->state = NP_TASK_PENDING;
    task->progress = 0;
    task->created_at = task->updated_at = time(NULL);
    pthread_mutex_unlock(&tasks_lock);

    work_enqueue(task->id);
    return task;
}

const np_task_t *np_task_get(const char *id) {
    pthread_mutex_lock(&tasks_lock);
    np_task_t *t = find_task(id);
    pthread_mutex_unlock(&tasks_lock);
    return t;
}

cJSON *np_task_to_json(const np_task_t *task) {
    if (!task) {
        return NULL;
    }
    cJSON *obj = cJSON_CreateObject();
    cJSON_AddStringToObject(obj, "id", task->id);
    cJSON_AddStringToObject(obj, "type", task->type);
    cJSON_AddStringToObject(obj, "status", state_str(task->state));
    cJSON_AddNumberToObject(obj, "progress", task->progress);
    char ts[32];
    np_iso8601(task->created_at, ts, sizeof ts);
    cJSON_AddStringToObject(obj, "created_at", ts);
    np_iso8601(task->updated_at, ts, sizeof ts);
    cJSON_AddStringToObject(obj, "updated_at", ts);
    if (task->summary) {
        cJSON_AddItemToObject(obj, "summary", cJSON_Duplicate(task->summary, 1));
    }
    return obj;
}

cJSON *np_task_list_json(void) {
    cJSON *arr = cJSON_CreateArray();
    pthread_mutex_lock(&tasks_lock);
    for (size_t i = 0; i < task_count; i++) {
        cJSON_AddItemToArray(arr, np_task_to_json(&tasks[i]));
    }
    pthread_mutex_unlock(&tasks_lock);
    return arr;
}
