#ifndef NP_I18N_H
#define NP_I18N_H

#include <libintl.h>
#include <locale.h>

#define _(String) gettext(String)
#define N_(String) (String)

void np_init_i18n(void);

#endif /* NP_I18N_H */
