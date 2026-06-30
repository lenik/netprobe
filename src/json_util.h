#ifndef NP_JSON_UTIL_H
#define NP_JSON_UTIL_H

#include "status.h"

#include <cjson/cJSON.h>
#include <stdint.h>

cJSON *np_json_status(np_status_t status);
cJSON *np_json_probe_result(const char *name, np_status_t status, int64_t latency_ms,
                              const char *detail);
void np_json_add_string_array(cJSON *obj, const char *key, const char **items, int count);

#endif /* NP_JSON_UTIL_H */
