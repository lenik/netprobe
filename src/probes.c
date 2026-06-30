/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "probes.h"

#include "util.h"

#include <arpa/inet.h>
#include <curl/curl.h>
#include <errno.h>
#include <fcntl.h>
#include <netdb.h>
#include <netinet/in.h>
#include <netinet/ip_icmp.h>
#include <poll.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <unistd.h>

static void set_result(np_probe_result_t *r, np_status_t st, int64_t ms, const char *detail) {
    r->status = st;
    r->latency_ms = ms;
    r->address_count = 0;
    if (detail) {
        snprintf(r->detail, sizeof r->detail, "%s", detail);
    } else {
        r->detail[0] = '\0';
    }
}

static int set_nonblock(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0) {
        return -1;
    }
    return fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

static int wait_connect(int fd, int timeout_ms) {
    struct pollfd pfd = {.fd = fd, .events = POLLOUT};
    int pr = poll(&pfd, 1, timeout_ms);
    if (pr < 0) {
        return -1;
    }
    if (pr == 0) {
        errno = ETIMEDOUT;
        return -1;
    }
    int err = 0;
    socklen_t len = sizeof err;
    if (getsockopt(fd, SOL_SOCKET, SO_ERROR, &err, &len) < 0) {
        return -1;
    }
    if (err == 0) {
        return 0;
    }
    errno = err;
    return -1;
}

np_probe_result_t np_tcp_probe(const char *host, int port, int timeout_ms) {
    np_probe_result_t r = {0};
    char portstr[16];
    snprintf(portstr, sizeof portstr, "%d", port);

    struct addrinfo hints = {.ai_family = AF_UNSPEC, .ai_socktype = SOCK_STREAM};
    struct addrinfo *res = NULL;
    int64_t start = np_now_ms();
    if (getaddrinfo(host, portstr, &hints, &res) != 0) {
        set_result(&r, NP_STATUS_DNS_ERROR, np_now_ms() - start, gai_strerror(errno));
        return r;
    }

    int fd = -1;
    for (struct addrinfo *ai = res; ai; ai = ai->ai_next) {
        fd = socket(ai->ai_family, ai->ai_socktype, ai->ai_protocol);
        if (fd < 0) {
            continue;
        }
        set_nonblock(fd);
        int rc = connect(fd, ai->ai_addr, ai->ai_addrlen);
        if (rc == 0 || (rc < 0 && errno == EINPROGRESS)) {
            if (wait_connect(fd, timeout_ms) == 0) {
                break;
            }
        }
        close(fd);
        fd = -1;
    }
    freeaddrinfo(res);

    if (fd < 0) {
        set_result(&r, np_status_from_errno(errno), np_now_ms() - start, strerror(errno));
        return r;
    }
    close(fd);
    set_result(&r, NP_STATUS_OK, np_now_ms() - start, NULL);
    return r;
}

static uint16_t checksum(void *data, int len) {
    uint32_t sum = 0;
    uint16_t *p = data;
    while (len > 1) {
        sum += *p++;
        len -= 2;
    }
    if (len == 1) {
        sum += *(uint8_t *)p;
    }
    while (sum >> 16) {
        sum = (sum & 0xffff) + (sum >> 16);
    }
    return (uint16_t)(~sum);
}

np_probe_result_t np_icmp_probe(const char *host, int timeout_ms) {
    np_probe_result_t r = {0};
    int64_t start = np_now_ms();

    struct addrinfo hints = {.ai_family = AF_INET, .ai_socktype = SOCK_RAW, .ai_protocol = IPPROTO_ICMP};
    struct addrinfo *res = NULL;
    if (getaddrinfo(host, NULL, &hints, &res) != 0 || !res) {
        set_result(&r, NP_STATUS_DNS_ERROR, np_now_ms() - start, "resolve failed");
        return r;
    }

    int fd = socket(AF_INET, SOCK_RAW, IPPROTO_ICMP);
    if (fd < 0) {
        freeaddrinfo(res);
        if (errno == EPERM || errno == EACCES) {
            set_result(&r, NP_STATUS_PERMISSION_DENIED, np_now_ms() - start,
                       "CAP_NET_RAW or root required");
        } else {
            set_result(&r, NP_STATUS_NOT_SUPPORTED, np_now_ms() - start, strerror(errno));
        }
        return r;
    }

    char packet[64];
    memset(packet, 0, sizeof packet);
    struct icmphdr *icmp = (struct icmphdr *)packet;
    icmp->type = ICMP_ECHO;
    icmp->un.echo.id = (uint16_t)getpid();
    icmp->un.echo.sequence = 1;
    icmp->checksum = checksum(packet, 64);

    struct sockaddr_in *dst = (struct sockaddr_in *)res->ai_addr;
    if (sendto(fd, packet, 64, 0, (struct sockaddr *)dst, sizeof *dst) < 0) {
        close(fd);
        freeaddrinfo(res);
        set_result(&r, np_status_from_errno(errno), np_now_ms() - start, strerror(errno));
        return r;
    }

    struct pollfd pfd = {.fd = fd, .events = POLLIN};
    int pr = poll(&pfd, 1, timeout_ms);
    close(fd);
    freeaddrinfo(res);

    if (pr < 0) {
        set_result(&r, NP_STATUS_FAILED, np_now_ms() - start, strerror(errno));
    } else if (pr == 0) {
        set_result(&r, NP_STATUS_TIMEOUT, np_now_ms() - start, NULL);
    } else {
        set_result(&r, NP_STATUS_OK, np_now_ms() - start, NULL);
    }
    return r;
}

static int build_dns_query(const char *domain, uint8_t *buf, size_t buflen) {
    if (buflen < 512) {
        return -1;
    }
    memset(buf, 0, 512);
    uint8_t *p = buf + 12;
    const char *label = domain;
    while (*label) {
        const char *dot = strchr(label, '.');
        size_t len = dot ? (size_t)(dot - label) : strlen(label);
        if (len > 63) {
            return -1;
        }
        *p++ = (uint8_t)len;
        memcpy(p, label, len);
        p += len;
        if (!dot) {
            break;
        }
        label = dot + 1;
    }
    *p++ = 0;
    *p++ = 0;
    *p++ = 1; /* A */
    *p++ = 0;
    *p++ = 1; /* IN */
    size_t qlen = (size_t)(p - buf);
    buf[0] = 0;
    buf[1] = 1; /* ID */
    return (int)qlen;
}

static int parse_dns_response(const uint8_t *buf, int len, np_probe_result_t *r) {
    if (len < 12) {
        return -1;
    }
    int qd = (buf[4] << 8) | buf[5];
    int an = (buf[6] << 8) | buf[7];
    if (qd < 1 || an < 1) {
        return -1;
    }
    const uint8_t *p = buf + 12;
    while (*p) {
        p += *p + 1;
    }
    p += 5;
    for (int i = 0; i < an && r->address_count < 8; i++) {
        if ((*p & 0xc0) == 0xc0) {
            p += 2;
        } else {
            while (*p) {
                p += *p + 1;
            }
            p++;
        }
        uint16_t type = (p[0] << 8) | p[1];
        p += 8;
        uint16_t rdlen = (p[0] << 8) | p[1];
        p += 2;
        if (type == 1 && rdlen == 4) {
            snprintf(r->addresses[r->address_count++], 128, "%u.%u.%u.%u", p[0], p[1], p[2],
                     p[3]);
        } else if (type == 28 && rdlen == 16) {
            char tmp[INET6_ADDRSTRLEN];
            if (inet_ntop(AF_INET6, p, tmp, sizeof tmp)) {
                snprintf(r->addresses[r->address_count++], 128, "%s", tmp);
            }
        }
        p += rdlen;
    }
    return r->address_count > 0 ? 0 : -1;
}

np_probe_result_t np_udp_dns_probe(const char *resolver, const char *domain, int timeout_ms) {
    np_probe_result_t r = {0};
    int64_t start = np_now_ms();

    int fd = socket(AF_INET, SOCK_DGRAM, 0);
    if (fd < 0) {
        set_result(&r, NP_STATUS_FAILED, 0, strerror(errno));
        return r;
    }

    struct timeval tv;
    tv.tv_sec = timeout_ms / 1000;
    tv.tv_usec = (timeout_ms % 1000) * 1000;
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof tv);

    struct sockaddr_in sa = {0};
    sa.sin_family = AF_INET;
    sa.sin_port = htons(53);
    if (inet_pton(AF_INET, resolver, &sa.sin_addr) != 1) {
        close(fd);
        set_result(&r, NP_STATUS_DNS_ERROR, np_now_ms() - start, "invalid resolver");
        return r;
    }

    uint8_t query[512];
    int qlen = build_dns_query(domain, query, sizeof query);
    if (qlen < 0) {
        close(fd);
        set_result(&r, NP_STATUS_FAILED, np_now_ms() - start, "query build failed");
        return r;
    }

    if (sendto(fd, query, (size_t)qlen, 0, (struct sockaddr *)&sa, sizeof sa) < 0) {
        close(fd);
        set_result(&r, np_status_from_errno(errno), np_now_ms() - start, strerror(errno));
        return r;
    }

    uint8_t resp[1024];
    ssize_t n = recvfrom(fd, resp, sizeof resp, 0, NULL, NULL);
    close(fd);
    if (n < 0) {
        set_result(&r, errno == EAGAIN || errno == EWOULDBLOCK ? NP_STATUS_TIMEOUT : NP_STATUS_DNS_ERROR,
                   np_now_ms() - start, strerror(errno));
        return r;
    }

    if (parse_dns_response(resp, (int)n, &r) != 0) {
        set_result(&r, NP_STATUS_DNS_ERROR, np_now_ms() - start, "no answers");
        return r;
    }
    set_result(&r, NP_STATUS_OK, np_now_ms() - start, NULL);
    return r;
}

struct curl_buf {
    char *data;
    size_t len;
};

static size_t curl_write_cb(void *ptr, size_t size, size_t nmemb, void *userdata) {
    struct curl_buf *b = userdata;
    size_t n = size * nmemb;
    char *p = realloc(b->data, b->len + n + 1);
    if (!p) {
        return 0;
    }
    b->data = p;
    memcpy(b->data + b->len, ptr, n);
    b->len += n;
    b->data[b->len] = '\0';
    return n;
}

np_probe_result_t np_http_probe(const char *url, int timeout_ms, int use_tls) {
    np_probe_result_t r = {0};
    (void)use_tls;
    int64_t start = np_now_ms();

    CURL *curl = curl_easy_init();
    if (!curl) {
        set_result(&r, NP_STATUS_NOT_SUPPORTED, 0, "curl unavailable");
        return r;
    }

    struct curl_buf buf = {0};
    curl_easy_setopt(curl, CURLOPT_URL, url);
    curl_easy_setopt(curl, CURLOPT_NOBODY, 1L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT_MS, (long)timeout_ms);
    curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT_MS, (long)timeout_ms);
    curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, curl_write_cb);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, &buf);
    curl_easy_setopt(curl, CURLOPT_USERAGENT, "NetProbe/1.0");

    CURLcode rc = curl_easy_perform(curl);
    long http_code = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &http_code);
    curl_easy_cleanup(curl);
    free(buf.data);

    if (rc == CURLE_OPERATION_TIMEDOUT) {
        set_result(&r, NP_STATUS_TIMEOUT, np_now_ms() - start, curl_easy_strerror(rc));
    } else if (rc == CURLE_SSL_CONNECT_ERROR || rc == CURLE_PEER_FAILED_VERIFICATION) {
        set_result(&r, NP_STATUS_TLS_ERROR, np_now_ms() - start, curl_easy_strerror(rc));
    } else if (rc != CURLE_OK) {
        set_result(&r, NP_STATUS_HTTP_ERROR, np_now_ms() - start, curl_easy_strerror(rc));
    } else if (http_code >= 400) {
        char detail[64];
        snprintf(detail, sizeof detail, "HTTP %ld", http_code);
        set_result(&r, NP_STATUS_HTTP_ERROR, np_now_ms() - start, detail);
    } else {
        set_result(&r, NP_STATUS_OK, np_now_ms() - start, NULL);
    }
    return r;
}

np_probe_result_t np_doh_query(const char *domain, int timeout_ms) {
    char url[512];
    snprintf(url, sizeof url,
             "https://cloudflare-dns.com/dns-query?name=%s&type=A", domain);
    np_probe_result_t r = np_http_probe(url, timeout_ms, 1);
    if (r.status == NP_STATUS_OK) {
        snprintf(r.detail, sizeof r.detail, "DoH Cloudflare");
    }
    return r;
}
