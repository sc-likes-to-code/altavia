#!/bin/bash
# Full car pipeline: model, levels of detail, occlusion, compression.  usage: cars.sh WORKDIR car...
cd "$(dirname "$0")"; W=$1; shift; mkdir -p $W ../public/models
one() { c=$1; python3 build_cars.py $W $c | tail -2 | cut -c1-120; if [ $c = wheels ]; then node pack_car.mjs $W/${c}_raw.glb $W/$c "0.0006"; elif [[ "hatch estate van" == *$c* ]]; then node pack_car.mjs $W/${c}_raw.glb $W/$c "0.003:gap+badge,0.012:cabin+steering+gap+seal+script+badge+headliner+lampbowl"; else node pack_car.mjs $W/${c}_raw.glb $W/$c "0.0005,0.0025:gap,0.010:cabin+steering+gap+seal+script+badge+wing+headliner+lampbowl"; fi | grep tris; if [ $c = wheels ]; then node pack.mjs $W/${c}_0.glb ../public/models/$c.glb 14 | tail -1; return; fi; for f in $W/${c}_[0-9].glb; do b=$(basename $f .glb); python3 bake_ao.py $f $W/$b.ao.glb; node pack.mjs $W/$b.ao.glb ../public/models/$b.glb 14 | tail -1; done; }
for c in "$@"; do one $c & done; wait
