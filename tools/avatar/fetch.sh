#!/bin/sh
# Downloads the clips convert.py packs into avatar.bin.gz, into the directory given: Quaternius's Universal Animation
# Library 1 and 2 (CC0 1.0, quaternius.com; mirrored on OpenGameArt). Library 2 brings the nod and head shake, library 1
# the idle and hit clips. The bodies come from Quaternius's Universal Base Characters (CC0 1.0), the free Standard zip
# from quaternius.itch.io/universal-base-characters, downloaded by hand: copy the Superhero_Male_FullBody and
# Superhero_Female_FullBody .gltf and .bin files from its "Base Characters/Godot - UE" folder into the same directory,
# and the hair meshes (Hairstyles/Origin at 0/glTF (Godot): the Hair_*.gltf and .bin files) into a "hair" folder in it.
set -e
D="${1:?usage: sh fetch.sh DIR}"; mkdir -p "$D"
curl -sfL https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip -o "$D/ual2.zip"
unzip -q -o -j "$D/ual2.zip" "*Unreal-Godot/UAL2_Standard.glb" -d "$D" && mv "$D/UAL2_Standard.glb" "$D/ual2.glb"
curl -sfL https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip -o "$D/ual1.zip"
unzip -q -o -j "$D/ual1.zip" "*AnimationLibrary_Godot_Standard.glb" -d "$D" && mv "$D/AnimationLibrary_Godot_Standard.glb" "$D/ual1.glb"
echo "fetched into $D"
