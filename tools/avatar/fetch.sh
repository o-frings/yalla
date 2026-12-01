#!/bin/sh
# Downloads what convert.py packs into avatar.bin.gz, into the directory given: Quaternius's Universal Animation
# Library 1 and 2 (CC0 1.0, quaternius.com; mirrored on OpenGameArt). Library 2 brings the male mannequin and the rig,
# its "Female Mannequin" folder the female one; library 1 brings the idle and hit clips.
set -e
D="${1:?usage: sh fetch.sh DIR}"; mkdir -p "$D"
curl -sfL https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip -o "$D/ual2.zip"
unzip -q -o -j "$D/ual2.zip" "*Unreal-Godot/UAL2_Standard.glb" -d "$D" && mv "$D/UAL2_Standard.glb" "$D/ual2.glb"
unzip -q -o -j "$D/ual2.zip" "*Female Mannequin/Unreal-Godot/Mannequin_F.glb" -d "$D" && mv "$D/Mannequin_F.glb" "$D/mannequin_f.glb"
curl -sfL https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip -o "$D/ual1.zip"
unzip -q -o -j "$D/ual1.zip" "*AnimationLibrary_Godot_Standard.glb" -d "$D" && mv "$D/AnimationLibrary_Godot_Standard.glb" "$D/ual1.glb"
echo "fetched into $D"
