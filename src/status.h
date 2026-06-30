#ifndef NP_STATUS_H
#define NP_STATUS_H

typedef enum {
    NP_STATUS_OK = 0,
    NP_STATUS_FAILED,
    NP_STATUS_TIMEOUT,
    NP_STATUS_REFUSED,
    NP_STATUS_CLOSED,
    NP_STATUS_UNREACHABLE,
    NP_STATUS_DNS_ERROR,
    NP_STATUS_TLS_ERROR,
    NP_STATUS_HTTP_ERROR,
    NP_STATUS_PERMISSION_DENIED,
    NP_STATUS_NOT_SUPPORTED,
    NP_STATUS_UNKNOWN,
} np_status_t;

const char *np_status_str(np_status_t status);
np_status_t np_status_from_errno(int err);

#endif /* NP_STATUS_H */
