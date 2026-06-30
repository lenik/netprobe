/*
 * Copyright (C) 2026 Lenik <netprobe@bodz.net>
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

#include "config.h"
#include "i18n.h"

void np_init_i18n(void)
{
    setlocale(LC_ALL, "");
    bindtextdomain(TEXT_DOMAIN, LOCALEDIR);
    textdomain(TEXT_DOMAIN);
}
