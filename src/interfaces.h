#ifndef NP_INTERFACES_H
#define NP_INTERFACES_H

#include <cjson/cJSON.h>

cJSON *np_collect_interfaces(void);
cJSON *np_collect_routes(void);
cJSON *np_collect_resolvers(cJSON *out);
const char *np_default_gateway(cJSON *routes);
const char *np_default_interface(cJSON *interfaces);

#endif /* NP_INTERFACES_H */
