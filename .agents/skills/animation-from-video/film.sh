#!/bin/bash
# Renders a first-person animation as a grid of frames. Needs the game's server on port 5859 and Microsoft Edge.
# usage: bash film.sh OUT.png "gun=elite&act=inspect&n=28&cols=5" [WIDTHxHEIGHT]
#   gun: weapon id    act: reload (default), draw, inspect, rest, or of a knife slash, slash2 (the second of two), stab,
#        or of a grenade pin (dur: seconds to show; it stays in its last pose), throw, lob, tap (thrown at once, the pin hardly pulled)    n: frames    cols: columns
#   weapon ids: the keys of WEAPONS in public/shared/weapons.js (knife = the karambit) and the models of KNIVES in public/shared/knives.js (knife_m9 ...)
#   v: which of several draws / inspects of a knife (0, 1 ...)
#   rows that do not fit in the image are cut off: at the default size, 5 columns fit 6 rows. For more, raise cols or HEIGHT
#   t: the times to show, in seconds, e.g. t=0,0.4,1.2 (instead of n)
#   k0, k1: part of the move to show, 0 to 1    x, y, w: crop, as parts of the picture    empty=0: a reload with rounds left
here=$(cd "$(dirname "$0")" && pwd); public="$here/../../../public"
out=$(cygpath -w "$(realpath -m "$1")"); size=${3:-1500x1060}; page="__film$$.html"
cp "$here/film.html" "$public/$page"; trap 'rm -f "$public/$page"; [ -n "$slot" ] && rmdir "$slot"' EXIT
rm -f "$1"
# at most two renders at once (more overheat the machine)
slot=; while [ -z "$slot" ]; do for s in 1 2; do mkdir "${TMPDIR:-/tmp}/film-slot$s" 2>/dev/null && { slot=${TMPDIR:-/tmp}/film-slot$s; break; }; done; [ -z "$slot" ] && { find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'film-slot*' -mmin +5 -exec rmdir {} \; 2>/dev/null; sleep 1; }; done
node "$(cygpath -w "$here/shot.mjs")" "$out" "http://localhost:5859/$page?$2" "${size%x*}" "${size#*x}"
