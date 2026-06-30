project(
    'netprobe',
    'c',
    'cpp',
    version: run_command(
        'sh',
        '-c', '''
        v=$(git describe --tags --always --dirty 2>/dev/null || true)
        v=${v#v}
        if [ -n "$v" ]; then
            if [ "${v%.*}" = "$v" ]; then
                v="0.0.0-$v"
            fi
            printf "%s" "$v"
        else
            echo "0.0.0"
        fi
        ''',
        check: false,
    ).stdout().strip(),
    license: 'AGPL-3.0-or-later',
    default_options: [
        'c_std=c99',
        'warning_level=2',
    ],
)

project_author = 'Lenik'
project_email = 'netprobe@bodz.net'
project_year = 2026

fs = import('fs')
c = meson.get_compiler('c')
cpp = meson.get_compiler('cpp')

prefix = get_option('prefix')
bindir = prefix / get_option('bindir')
datadir = prefix / get_option('datadir')
libdir = prefix / get_option('libdir')
localedir = prefix / get_option('localedir')
mandir = prefix / get_option('mandir')
pkgdatadir = datadir / meson.project_name()
pkgdocdir = datadir / 'doc' / meson.project_name()

config_h = configuration_data()
config_h.set_quoted('PROJECT_VERSION', meson.project_version())
config_h.set_quoted('PROJECT_AUTHOR', project_author)
config_h.set_quoted('PROJECT_EMAIL', project_email)
config_h.set('PROJECT_YEAR', project_year)

config_h.set_quoted('PREFIX', prefix)
config_h.set_quoted('DATADIR', datadir)
config_h.set_quoted('MANDIR', mandir)
config_h.set_quoted('PKGDATADIR', pkgdatadir)
config_h.set_quoted('LOCALEDIR', localedir)
config_h.set_quoted('TEXT_DOMAIN', 'netprobe')

configure_file(
    output: 'config.h',
    configuration: config_h,
)

thread_dep = dependency('threads')
curl_dep = dependency('libcurl')
cjson_dep = dependency('libcjson', required: false)
if not cjson_dep.found()
    cjson_dep = c.find_library('cjson', required: true)
endif
civetweb_dep = c.find_library('civetweb', required: true)
intl_dep = dependency('intl', required: false)

lib_objects = []

# Build assets.zip every time (no file dependency)
assets_dir = meson.current_source_dir() / 'assets'
assets_src = 'src/assets.s'
if fs.exists(assets_dir) and fs.exists(assets_src)
    build_dir = meson.current_build_dir()
    assets_zip = custom_target(
        'assets_zip',
        output: 'assets.zip',
        input: [],
        command: [
            'sh',
            '-c', 'dst=$(readlink -f "@1@"); cd "@0@" && zip -r "$dst" .'.format(assets_dir, '@OUTPUT@'),
        ],
        #build_always : true,
        build_by_default: true,
        install: false,
    )

    # Compile assembly file that embeds assets.zip using .incbin
    # Use configure_file to copy assets.s to build directory
    assets_s = configure_file(
        input: 'src/assets.s',
        output: 'assets.s',
        copy: true,
    )

    # Compile the assembly file (assets.zip will be in the same directory)
    as = find_program('as', required: true)
    assets_o = custom_target(
        'assets_o',
        output: 'assets.o',
        input: [assets_s, assets_zip],
        command: [as, '-o', '@OUTPUT@', '@INPUT0@'],
        depends: assets_zip,
    )

    lib_objects += [assets_o]
endif

c_pch = 'src/c_pch.h'

lib_inc = [
    include_directories('src'),
]

lib_deps = [
    thread_dep,
    curl_dep,
    cjson_dep,
    civetweb_dep,
    intl_dep,
]

subdir('po')

lib_sources = [
    'src/i18n.c',
    'src/status.c',
    'src/util.c',
    'src/json_util.c',
    'src/host.c',
    'src/interfaces.c',
    'src/ports.c',
    'src/proxies.c',
    'src/probes.c',
    'src/dns_diag.c',
    'src/reachability.c',
    'src/gateway_diag.c',
    'src/tasks.c',
    'src/server.c',
]

lib_version = meson.project_version().split('-')[0]
lib_soversion = lib_version.split('.')[0]

lib_netprobe = shared_library(
    'netprobe',
    lib_sources,
    lib_objects,
    c_pch: c_pch,
    include_directories: lib_inc,
    dependencies: lib_deps,
    version: lib_version,
    soversion: lib_soversion,
    install: true,
    install_dir: libdir,
)

lib_netprobe_static = static_library(
    'netprobe',
    lib_sources,
    lib_objects,
    c_pch: c_pch,
    include_directories: lib_inc,
    dependencies: lib_deps,
)

netprobe_dep = declare_dependency(
    link_with: lib_netprobe,
    include_directories: lib_inc,
)
netprobe_static_dep = declare_dependency(
    link_with: lib_netprobe_static,
    include_directories: lib_inc,
)

meson.override_dependency('netprobe', netprobe_dep)
meson.override_dependency('netprobe-static', netprobe_static_dep)

# ---- pkg-config ----
pkgconfig = import('pkgconfig')
pkgconfig.generate(
    lib_netprobe,
    name: 'netprobe',
    description: 'NetProbe diagnostic library',
    version: meson.project_version(),
    subdirs: 'netprobe',
    requires: ['libcurl', 'libcjson'],
)

pkgconfig.generate(
    lib_netprobe_static,
    name: 'netprobe-static',
    description: 'NetProbe diagnostic library (static)',
    version: meson.project_version(),
    subdirs: 'netprobe',
    requires: ['libcurl', 'libcjson'],
)

# ---- Headers for mesonfmt package (includedir/meson) ----
find_other_cmd = run_command(
    'find',
    'src',
    '-name', '*.h',
    '-o',
    '-name', '*.hpp',
    '-o',
    '-type', 'd',
    '-o',
    '-print',
    check: true,
)
other_files = find_other_cmd.stdout().strip().split('\n')

other_list = []
foreach f : other_files
    other_list += f.substring(4)
endforeach

install_subdir(
    'src',
    install_dir: get_option('includedir'),
    exclude_files: other_list,
    strip_directory: true,
)

app_sources = [
    'src/netprobe.c',
]

foreach source : app_sources
    split = source.split('/')
    base = split[-1]
    name = fs.stem(base)
    executable(
        name,
        source,
        c_pch: c_pch,
        include_directories: lib_inc,
        dependencies: lib_deps,
        link_with: lib_netprobe_static,
        install: true,
        install_dir: bindir,
    )
endforeach

bash_files = [
    'netprobe.bash',
]

foreach file : bash_files
    name = fs.stem(file)
    install_data(
        file,
        install_dir: datadir / 'bash-completion' / 'completions',
        rename: name,
    )
endforeach

install_data(
    [
        'LICENSE',
        'README.md',
        'README-zh.md',
        'CHANGELOG.md',
    ],
    install_dir: pkgdocdir,
)

config_man = configuration_data()
config_man.set('PROJECT_VERSION', meson.project_version())
config_man.set('PROJECT_AUTHOR', project_author)
config_man.set('PROJECT_EMAIL', project_email)
config_man.set('PROJECT_YEAR', project_year)

configure_file(
    input: 'netprobe.1.in',
    output: 'netprobe.1',
    configuration: config_man,
    install: true,
    install_dir: mandir / 'man1',
)

# look task: list what installed files looks like
# ninja install <tmpdir> && tree <tmpdir> && rm -fr <tmpdir>
run_target(
    'look',
    command: [
        'bash',
        '-euc', '''
            tmpdir=$(mktemp -d)
            DESTDIR=$tmpdir meson install -C "@BUILD_ROOT@"
            tree "$tmpdir"
            rm -fr "$tmpdir"
        ''',
    ],
)

# Fast local debugging against the active installation prefix:
# symlink installed paths to project/build outputs.
run_target(
    'install-symlinks',
    command: [
        'bash',
        '-euc', '''
            prefix="@0@"
            bindir="@1@"
            datadir="@2@"
            localedir="@3@"
            mandir="@4@"

            mkdir -p "$bindir" "$datadir/bash-completion/completions" "$localedir" "$mandir/man1"

            sudo ln -sfn "@BUILD_ROOT@/netprobe" "$bindir/netprobe"
            sudo ln -sfn "@BUILD_ROOT@/netprobe.1" "$mandir/man1/netprobe.1"
            sudo ln -sfn "@SOURCE_ROOT@/netprobe.bash" "$datadir/bash-completion/completions/netprobe"

            printf "Symlinks installed under %s\n" "$prefix"
        '''.format(
            get_option('prefix'), #
            bindir,
            datadir,
            localedir,
            mandir,
        ),
    ],
)

run_target(
    'uninstall-symlinks',
    command: [
        'bash',
        '-euc', '''
            prefix="@0@"
            bindir="@1@"
            datadir="@2@"
            localedir="@3@"
            mandir="@4@"

            for p in \
                "$bindir/netprobe" \
                "$mandir/man1/netprobe.1" \
                "$datadir/bash-completion/completions/netprobe"
            do
                if [ -L "$p" ]; then
                    sudo rm -f "$p"
                    printf "Removed %s\n" "$p"
                else
                    printf "Skipped (not a symlink): %s\n" "$p"
                fi
            done
        '''.format(
            get_option('prefix'), #
            bindir,
            datadir,
            localedir,
            mandir,
        ),
    ],
)

subdir('tests')