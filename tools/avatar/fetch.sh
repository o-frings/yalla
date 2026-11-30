#!/bin/sh
# Downloads the MakeHuman 1.x sources (CC0 1.0) that convert.py packs into avatar.bin.gz, into the directory given.
set -e
D="${1:?usage: sh fetch.sh DIR}"; B=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman
mkdir -p "$D/t"
curl -sfL "$B/data/3dobjs/base.obj" -o "$D/base.obj"
curl -sfL "$B/plugins/0_modeling_a_measurement.py" -o "$D/measure.py"
curl -sfL "$B/data/rigs/default_weights.mhw" -o "$D/default_weights.mhw"
curl -sfL "$B/license.txt" -o "$D/license.txt"
for e in african asian caucasian; do for s in male female; do curl -sfL "$B/data/targets/macrodetails/$e-$s-young.target" -o "$D/t/$e-$s-young.target"; done; done
for s in male female; do for m in minmuscle averagemuscle maxmuscle; do for w in minweight averageweight maxweight; do
  curl -sfL "$B/data/targets/macrodetails/universal-$s-young-$m-$w.target" -o "$D/t/universal-$s-young-$m-$w.target"; done; done; done
for m in neck-circ upperarm-circ bust-circ underbust-circ waist-circ hips-circ thigh-circ calf-circ upperleg-height lowerleg-height napetowaist-dist upperarm-length lowerarm-length shoulder-dist; do
  for d in incr decr; do curl -sfL "$B/data/targets/measure/measure-$m-$d.target" -o "$D/t/measure-$m-$d.target"; done; done
echo "fetched into $D"
