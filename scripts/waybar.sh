#!/bin/bash

if [[ ${1-} != reload ]]; then
    printf 'Usage: %s reload\n' "$0" >&2
    exit 1
fi

pkill -USR2 -u "$EUID" -x 'waybar|\.waybar-wrapped' ||
    hyprctl eval 'hl.exec_cmd("waybar")' >/dev/null
