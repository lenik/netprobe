# bash completion for netprobe

_netprobe()
{
    local cur prev words cword
    _init_completion || return

    local commands='serve check dns ports gateway'
    local serve_opts='--host --port --token'
    local global_opts='--help --version'

    if [[ $cword -eq 1 ]]; then
        COMPREPLY=($(compgen -W "$commands $global_opts" -- "$cur"))
        return
    fi

    case "${words[1]}" in
        serve)
            if [[ $cur == -* ]]; then
                COMPREPLY=($(compgen -W "$serve_opts" -- "$cur"))
            fi
            ;;
        check)
            if [[ $cur == -* ]]; then
                COMPREPLY=($(compgen -W '--json' -- "$cur"))
            fi
            ;;
        dns)
            if [[ $cur == -* ]]; then
                COMPREPLY=()
            else
                _filedir
            fi
            ;;
        ports|gateway)
            if [[ $cur == -* ]]; then
                COMPREPLY=($(compgen -W "$global_opts" -- "$cur"))
            fi
            ;;
        -h|--help|--version)
            COMPREPLY=()
            ;;
        *)
            COMPREPLY=($(compgen -W "$commands $global_opts" -- "$cur"))
            ;;
    esac
}

complete -F _netprobe netprobe
