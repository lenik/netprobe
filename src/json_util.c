/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#include "json_util.h"

cJSON *np_json_status(np_status_t status) {
    return cJSON_CreateString(np_status_str(status));
}

cJSON *np_json_probe_result(const char *name, np_status_t status, int64_t latency_ms,
                              const char *detail) {
    cJSON *obj = cJSON_CreateObject();
    if (!obj) {
        return NULL;
    }
    cJSON_AddStringToObject(obj, "name", name ? name : "");
    cJSON_AddStringToObject(obj, "status", np_status_str(status));
    cJSON_AddNumberToObject(obj, "latency_ms", (double)latency_ms);
    if (detail && detail[0]) {
        cJSON_AddStringToObject(obj, "detail", detail);
    }
    return obj;
}

void np_json_add_string_array(cJSON *obj, const char *key, const char **items, int count) {
    cJSON *arr = cJSON_CreateArray();
    if (!arr) {
        return;
    }
    for (int i = 0; i < count; i++) {
        cJSON_AddItemToArray(arr, cJSON_CreateString(items[i] ? items[i] : ""));
    }
    cJSON_AddItemToObject(obj, key, arr);
}
