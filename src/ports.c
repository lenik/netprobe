/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#define _GNU_SOURCE
#define _POSIX_C_SOURCE 200809L

#include "ports.h"

#include "util.h"

#include <arpa/inet.h>
#include <cjson/cJSON.h>
#include <dirent.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const char *tcp_state_str(unsigned int st) {
    switch (st) {
    case 0x01:
        return "ESTABLISHED";
    case 0x02:
        return "SYN_SENT";
    case 0x03:
        return "SYN_RECV";
    case 0x04:
        return "FIN_WAIT1";
    case 0x05:
        return "FIN_WAIT2";
    case 0x06:
        return "TIME_WAIT";
    case 0x07:
        return "CLOSE";
    case 0x08:
        return "CLOSE_WAIT";
    case 0x09:
        return "LAST_ACK";
    case 0x0A:
        return "LISTEN";
    case 0x0B:
        return "CLOSING";
    default:
        return "UNKNOWN";
    }
}

static const char *guess_service(const char *proto, int port) {
    if (strcmp(proto, "tcp") == 0) {
        switch (port) {
        case 22:
            return "ssh";
        case 80:
            return "http";
        case 443:
            return "https";
        case 53:
            return "dns";
        case 1080:
            return "socks";
        case 8080:
            return "http-alt";
        default:
            return "";
        }
    }
    if (strcmp(proto, "udp") == 0 && port == 53) {
        return "dns";
    }
    return "";
}

typedef struct {
    unsigned long inode;
    int pid;
    char process[256];
} inode_map_t;

static inode_map_t *inode_maps = NULL;
static size_t inode_map_count = 0;

static void inode_map_add(unsigned long inode, int pid, const char *comm) {
    inode_maps = realloc(inode_maps, (inode_map_count + 1) * sizeof *inode_maps);
    if (!inode_maps) {
        return;
    }
    inode_maps[inode_map_count].inode = inode;
    inode_maps[inode_map_count].pid = pid;
    snprintf(inode_maps[inode_map_count].process, sizeof inode_maps[inode_map_count].process,
             "%s", comm ? comm : "");
    inode_map_count++;
}

static void build_inode_map(void) {
    DIR *proc = opendir("/proc");
    if (!proc) {
        return;
    }
    struct dirent *de;
    while ((de = readdir(proc)) != NULL) {
        if (de->d_name[0] < '1' || de->d_name[0] > '9') {
            continue;
        }
        int pid = atoi(de->d_name);
        char comm[256] = {0};
        char commpath[512];
        snprintf(commpath, sizeof commpath, "/proc/%d/comm", pid);
        FILE *cf = fopen(commpath, "r");
        if (cf) {
            if (!fgets(comm, sizeof comm, cf)) {
                comm[0] = '\0';
            }
            fclose(cf);
        }
        char fdpath[512];
        snprintf(fdpath, sizeof fdpath, "/proc/%d/fd", pid);
        DIR *fd = opendir(fdpath);
        if (!fd) {
            continue;
        }
        struct dirent *fde;
        while ((fde = readdir(fd)) != NULL) {
            char linkpath[512], target[512];
            snprintf(linkpath, sizeof linkpath, "/proc/%d/fd/%s", pid, fde->d_name);
            ssize_t n = readlink(linkpath, target, sizeof target - 1);
            if (n <= 0) {
                continue;
            }
            target[n] = '\0';
            if (strncmp(target, "socket:[", 8) == 0) {
                unsigned long inode = strtoul(target + 8, NULL, 10);
                inode_map_add(inode, pid, comm);
            }
        }
        closedir(fd);
    }
    closedir(proc);
}

static void lookup_inode(unsigned long inode, int *pid, const char **process) {
    *pid = -1;
    *process = "";
    for (size_t i = 0; i < inode_map_count; i++) {
        if (inode_maps[i].inode == inode) {
            *pid = inode_maps[i].pid;
            *process = inode_maps[i].process;
            return;
        }
    }
}

static void parse_proc_net(cJSON *arr, const char *path, const char *proto, int is_ipv6) {
    FILE *f = fopen(path, "r");
    if (!f) {
        return;
    }
    char line[512];
    fgets(line, sizeof line, f);
    while (fgets(line, sizeof line, f)) {
        unsigned int local_port, state = 0;
        char local_hex[64];
        unsigned long inode = 0;
        int n = sscanf(line, " %*d: %63s %*s %x %*s %*s %*s %*s %*s %lu", local_hex, &state,
                       &inode);
        if (n < 2) {
            continue;
        }
        char addr[INET6_ADDRSTRLEN] = {0};
        char port_hex[16] = {0};
        size_t hlen = strlen(local_hex);
        if (hlen < 9) {
            continue;
        }
        strncpy(port_hex, local_hex + hlen - 4, 4);
        port_hex[4] = '\0';
        local_hex[hlen - 5] = '\0';
        np_parse_hex_ip(local_hex, is_ipv6, addr, sizeof addr);
        local_port = (unsigned int)strtoul(port_hex, NULL, 16);

        int pid = -1;
        const char *process = "";
        if (inode) {
            lookup_inode(inode, &pid, &process);
        }

        cJSON *entry = cJSON_CreateObject();
        cJSON_AddStringToObject(entry, "protocol", proto);
        cJSON_AddStringToObject(entry, "address", addr);
        cJSON_AddNumberToObject(entry, "port", local_port);
        if (strcmp(proto, "tcp") == 0 || strcmp(proto, "tcp6") == 0) {
            cJSON_AddStringToObject(entry, "state", tcp_state_str(state));
        } else {
            cJSON_AddStringToObject(entry, "state", "");
        }
        if (pid >= 0) {
            cJSON_AddNumberToObject(entry, "pid", pid);
            cJSON_AddStringToObject(entry, "process", process);
        }
        const char *svc = guess_service(proto, (int)local_port);
        if (svc[0]) {
            cJSON_AddStringToObject(entry, "service", svc);
        }
        cJSON_AddItemToArray(arr, entry);
    }
    fclose(f);
}

cJSON *np_collect_ports(void) {
    cJSON *arr = cJSON_CreateArray();
    if (!arr) {
        return NULL;
    }
    build_inode_map();
    parse_proc_net(arr, "/proc/net/tcp", "tcp", 0);
    parse_proc_net(arr, "/proc/net/tcp6", "tcp6", 1);
    parse_proc_net(arr, "/proc/net/udp", "udp", 0);
    parse_proc_net(arr, "/proc/net/udp6", "udp6", 1);
    free(inode_maps);
    inode_maps = NULL;
    inode_map_count = 0;
    return arr;
}
