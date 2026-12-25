#!/bin/bash
# Renders a first-person animation as a grid of frames. Needs the game's server on port 5859 and Microsoft Edge.
# usage: bash film.sh OUT.png "gun=elite&act=inspect&n=28&cols=5" [WIDTHxHEIGHT]
#   gun: weapon id    act: reload (default), draw or inspect    n: frames    cols: columns
#   weapon ids: the keys of WEAPONS in public/shared/weapons.js (knife = the karambit)
#   rows that do not fit in the image are cut off: at the default size, 5 columns fit 6 rows. For more, raise cols or HEIGHT
#   k0, k1: part of the move to show, 0 to 1    x, y, w: crop, as parts of the picture    empty=0: a reload with rounds left
here=$(cd "$(dirname "$0")" && pwd); public="$here/../../../public"
out=$(cygpath -w "$(realpath -m "$1")"); size=${3:-1500x1060}; page="__film$$.html"
cp "$here/film.html" "$public/$page"; trap 'rm -f "$public/$page"' EXIT
rm -f "$1"
for try in 1 2 3 4; do
  profile=$(mktemp -d)
  timeout 40 "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --user-data-dir="$(cygpath -w "$profile")" --no-first-run --hide-scrollbars --window-size=${size/x/,} --timeout=30000 --virtual-time-budget=$((60000 * try)) --screenshot="$out" "http://localhost:5859/$page?$2" >/dev/null 2>&1
  rm -rf "$profile" 2>/dev/null
  bytes=$(stat -c %s "$1" 2>/dev/null || echo 0)
  [ "$bytes" -gt 20000 ] && { echo "$1 ok"; exit 0; }
done
echo "$1 is blank: is the server running, and does node --check pass on the files you changed?"; exit 1
