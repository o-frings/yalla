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

# the skeleton, the hair and brows (MakeHuman system assets, CC0) and the animations (Quaternius, CC0)
curl -sfL "$B/data/rigs/default.mhskel" -o "$D/default.mhskel"
curl -sfL https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip -o "$D/sys.zip" && unzip -q -o "$D/sys.zip" -d "$D/assets"
curl -sfL https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip -o "$D/ual1.zip" && unzip -q -o -j "$D/ual1.zip" "*AnimationLibrary_Godot_Standard.glb" -d "$D" && mv "$D/AnimationLibrary_Godot_Standard.glb" "$D/ual1.glb"
curl -sfL https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip -o "$D/ual2.zip" && unzip -q -o -j "$D/ual2.zip" "*Unreal-Godot/UAL2_Standard.glb" -d "$D" && mv "$D/UAL2_Standard.glb" "$D/ual2.glb"
echo "fetched the rig, assets and animations into $D"
