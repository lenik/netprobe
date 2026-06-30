#ifndef NP_TASKS_H
#define NP_TASKS_H

#include <cjson/cJSON.h>
#include <stddef.h>
#include <time.h>

#define NP_MAX_TASKS 64

typedef enum {
    NP_TASK_PENDING,
    NP_TASK_RUNNING,
    NP_TASK_COMPLETED,
    NP_TASK_FAILED,
} np_task_state_t;

typedef struct {
    char id[37];
    char type[32];
    np_task_state_t state;
    int progress;
    cJSON *results;
    cJSON *summary;
    time_t created_at;
    time_t updated_at;
} np_task_t;

void np_tasks_init(int worker_count);
void np_tasks_shutdown(void);
const np_task_t *np_task_create(const char *type, cJSON *params);
const np_task_t *np_task_get(const char *id);
cJSON *np_task_to_json(const np_task_t *task);
cJSON *np_task_list_json(void);

#endif /* NP_TASKS_H */
