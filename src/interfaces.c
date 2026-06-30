/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "interfaces.h"

#include <arpa/inet.h>
#include <cjson/cJSON.h>
#include <ifaddrs.h>
#include <linux/if_packet.h>
#include <net/if.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static int read_mtu(const char *ifname) {
    char path[256];
    snprintf(path, sizeof path, "/sys/class/net/%s/mtu", ifname);
    FILE *f = fopen(path, "r");
    if (!f) {
        return -1;
    }
    int mtu = -1;
    if (fscanf(f, "%d", &mtu) != 1) {
        mtu = -1;
    }
    fclose(f);
    return mtu;
}

static void add_addr(cJSON *iface, const char *family, const char *addr) {
    cJSON *arr = cJSON_GetObjectItem(iface, family);
    if (!arr) {
        arr = cJSON_CreateArray();
        cJSON_AddItemToObject(iface, family, arr);
    }
    cJSON_AddItemToArray(arr, cJSON_CreateString(addr));
}

cJSON *np_collect_interfaces(void) {
    struct ifaddrs *ifap = NULL;
    cJSON *arr = cJSON_CreateArray();
    if (!arr) {
        return NULL;
    }

    if (getifaddrs(&ifap) != 0) {
        return arr;
    }

    for (struct ifaddrs *ifa = ifap; ifa; ifa = ifa->ifa_next) {
        if (!ifa->ifa_name) {
            continue;
        }

        cJSON *iface = NULL;
        cJSON *item = NULL;
        cJSON_ArrayForEach(item, arr) {
            const cJSON *name = cJSON_GetObjectItem(item, "name");
            if (cJSON_IsString(name) && strcmp(name->valuestring, ifa->ifa_name) == 0) {
                iface = item;
                break;
            }
        }
        if (!iface) {
            iface = cJSON_CreateObject();
            cJSON_AddStringToObject(iface, "name", ifa->ifa_name);
            cJSON_AddBoolToObject(iface, "up",
                                  (ifa->ifa_flags & IFF_UP) ? 1 : 0);
            cJSON_AddBoolToObject(iface, "loopback",
                                  (ifa->ifa_flags & IFF_LOOPBACK) ? 1 : 0);
            int mtu = read_mtu(ifa->ifa_name);
            if (mtu >= 0) {
                cJSON_AddNumberToObject(iface, "mtu", mtu);
            }
            cJSON_AddItemToArray(arr, iface);
        }

        if (!ifa->ifa_addr) {
            continue;
        }

        if (ifa->ifa_addr->sa_family == AF_PACKET) {
            struct sockaddr_ll *sll = (struct sockaddr_ll *)ifa->ifa_addr;
            if (sll->sll_halen >= 6) {
                char macstr[32];
                snprintf(macstr, sizeof macstr, "%02x:%02x:%02x:%02x:%02x:%02x",
                         sll->sll_addr[0], sll->sll_addr[1], sll->sll_addr[2],
                         sll->sll_addr[3], sll->sll_addr[4], sll->sll_addr[5]);
                cJSON_ReplaceItemInObject(iface, "mac", cJSON_CreateString(macstr));
            }
        } else if (ifa->ifa_addr->sa_family == AF_INET) {
            char buf[INET_ADDRSTRLEN];
            struct sockaddr_in *sin = (struct sockaddr_in *)ifa->ifa_addr;
            if (inet_ntop(AF_INET, &sin->sin_addr, buf, sizeof buf)) {
                add_addr(iface, "ipv4", buf);
            }
        } else if (ifa->ifa_addr->sa_family == AF_INET6) {
            char buf[INET6_ADDRSTRLEN];
            struct sockaddr_in6 *sin6 = (struct sockaddr_in6 *)ifa->ifa_addr;
            if (inet_ntop(AF_INET6, &sin6->sin6_addr, buf, sizeof buf)) {
                add_addr(iface, "ipv6", buf);
            }
        }
    }

    freeifaddrs(ifap);
    return arr;
}

cJSON *np_collect_resolvers(cJSON *out) {
    cJSON *resolvers = out ? out : cJSON_CreateArray();
    if (!resolvers) {
        return NULL;
    }
    FILE *f = fopen("/etc/resolv.conf", "r");
    if (!f) {
        return resolvers;
    }
    char line[512];
    while (fgets(line, sizeof line, f)) {
        char key[64], val[256];
        if (sscanf(line, "%63s %255s", key, val) == 2 && strcmp(key, "nameserver") == 0) {
            cJSON_AddItemToArray(resolvers, cJSON_CreateString(val));
        }
    }
    fclose(f);
    return resolvers;
}

cJSON *np_collect_routes(void) {
    cJSON *arr = cJSON_CreateArray();
    FILE *f = fopen("/proc/net/route", "r");
    if (!f || !arr) {
        if (f) {
            fclose(f);
        }
        return arr;
    }

    char line[512];
    if (!fgets(line, sizeof line, f)) {
        fclose(f);
        return arr;
    }

    while (fgets(line, sizeof line, f)) {
        char iface[64];
        unsigned int dest, gw, flags, ref, use, metric, mask;
        if (sscanf(line, "%63s %x %x %x %u %u %u %x", iface, &dest, &gw, &flags, &ref, &use,
                   &metric, &mask) < 7) {
            continue;
        }
        char dest_ip[64] = {0};
        char gw_ip[64] = {0};
        snprintf(dest_ip, sizeof dest_ip, "%u.%u.%u.%u", dest & 0xff, (dest >> 8) & 0xff,
                 (dest >> 16) & 0xff, (dest >> 24) & 0xff);
        snprintf(gw_ip, sizeof gw_ip, "%u.%u.%u.%u", gw & 0xff, (gw >> 8) & 0xff,
                 (gw >> 16) & 0xff, (gw >> 24) & 0xff);

        cJSON *route = cJSON_CreateObject();
        cJSON_AddStringToObject(route, "interface", iface);
        cJSON_AddStringToObject(route, "destination", dest_ip);
        cJSON_AddStringToObject(route, "gateway", gw_ip);
        cJSON_AddNumberToObject(route, "metric", metric);
        cJSON_AddBoolToObject(route, "default", dest == 0);
        cJSON_AddItemToArray(arr, route);
    }
    fclose(f);
    return arr;
}

const char *np_default_gateway(cJSON *routes) {
    if (!routes) {
        return NULL;
    }
    cJSON *r = NULL;
    cJSON_ArrayForEach(r, routes) {
        if (cJSON_IsTrue(cJSON_GetObjectItem(r, "default"))) {
            cJSON *gw = cJSON_GetObjectItem(r, "gateway");
            if (cJSON_IsString(gw) && gw->valuestring[0] && strcmp(gw->valuestring, "0.0.0.0") != 0) {
                return gw->valuestring;
            }
        }
    }
    return NULL;
}

const char *np_default_interface(cJSON *interfaces) {
    if (!interfaces) {
        return NULL;
    }
    cJSON *iface = NULL;
    cJSON_ArrayForEach(iface, interfaces) {
        if (cJSON_IsTrue(cJSON_GetObjectItem(iface, "up")) &&
            !cJSON_IsTrue(cJSON_GetObjectItem(iface, "loopback"))) {
            cJSON *name = cJSON_GetObjectItem(iface, "name");
            if (cJSON_IsString(name)) {
                return name->valuestring;
            }
        }
    }
    return NULL;
}
