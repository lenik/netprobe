#ifndef NP_UTIL_H
#define NP_UTIL_H

#include <stddef.h>
#include <stdint.h>
#include <time.h>

#define NP_DEFAULT_PORT 1078
#define NP_DEFAULT_HOST "127.0.0.1"
#define NP_DEFAULT_TIMEOUT_MS 3000

void np_uuid(char *out, size_t out_len);
int64_t np_now_ms(void);
void np_iso8601(time_t t, char *buf, size_t buflen);
char *np_strdup(const char *s);
int np_parse_hex_ip(const char *hex, int is_ipv6, char *out, size_t out_len);
int np_is_loopback_host(const char *host);

#endif /* NP_UTIL_H */
