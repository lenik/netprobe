i18n = import('i18n')

i18n.gettext(
    'netprobe',
    data_dirs: meson.project_source_root(),
    install: true,
)

run_target(
    'posync',
    command: [
        'sh',
        '-euc',
        'xgettext --from-code=UTF-8 -o "@SOURCE_ROOT@/po/netprobe.pot" -k_ -kN_ $(cat "@SOURCE_ROOT@/po/POTFILES")',
    ],
)
