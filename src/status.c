/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#include "status.h"

#include <errno.h>
#include <string.h>

const char *np_status_str(np_status_t status) {
    switch (status) {
    case NP_STATUS_OK:
        return "ok";
    case NP_STATUS_FAILED:
        return "failed";
    case NP_STATUS_TIMEOUT:
        return "timeout";
    case NP_STATUS_REFUSED:
        return "refused";
    case NP_STATUS_CLOSED:
        return "closed";
    case NP_STATUS_UNREACHABLE:
        return "unreachable";
    case NP_STATUS_DNS_ERROR:
        return "dns_error";
    case NP_STATUS_TLS_ERROR:
        return "tls_error";
    case NP_STATUS_HTTP_ERROR:
        return "http_error";
    case NP_STATUS_PERMISSION_DENIED:
        return "permission_denied";
    case NP_STATUS_NOT_SUPPORTED:
        return "not_supported";
    default:
        return "unknown";
    }
}

np_status_t np_status_from_errno(int err) {
    switch (err) {
    case ETIMEDOUT:
        return NP_STATUS_TIMEOUT;
    case ECONNREFUSED:
        return NP_STATUS_REFUSED;
    case EHOSTUNREACH:
    case ENETUNREACH:
        return NP_STATUS_UNREACHABLE;
    case EACCES:
    case EPERM:
        return NP_STATUS_PERMISSION_DENIED;
    default:
        return NP_STATUS_FAILED;
    }
}
