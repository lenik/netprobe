#ifndef NP_PROBES_H
#define NP_PROBES_H

#include "status.h"

#include <stddef.h>
#include <stdint.h>

typedef struct {
    np_status_t status;
    int64_t latency_ms;
    char detail[512];
    char addresses[8][128];
    int address_count;
} np_probe_result_t;

np_probe_result_t np_tcp_probe(const char *host, int port, int timeout_ms);
np_probe_result_t np_udp_dns_probe(const char *resolver, const char *domain, int timeout_ms);
np_probe_result_t np_http_probe(const char *url, int timeout_ms, int use_tls);
np_probe_result_t np_icmp_probe(const char *host, int timeout_ms);
np_probe_result_t np_doh_query(const char *domain, int timeout_ms);

#endif /* NP_PROBES_H */
