#!/bin/bash

image="${XDG_CONFIG_HOME:-$HOME/.config}/wallpapers/fall-echo-tries.png"
selection="${XDG_STATE_HOME:-$HOME/.local/state}/dotfiles/wallpaper"
if [[ ${1-} && $1 != -* ]]; then
  image=$1
  shift
elif [[ -r $selection ]]; then
  IFS= read -r selected < "$selection"
  if [[ -f $selected ]]; then
    image=$selected
  fi
fi
export HERDR_FOCUS_WALLPAPER="$image"
exec matugen image "$image" -t scheme-fidelity "$@"
