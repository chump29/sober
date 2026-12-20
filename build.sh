#!/usr/bin/env -S bash -e

for img in backend frontend; do
    pushd $img > /dev/null

    case "$img" in
        frontend) ./build.sh ;;
        backend) uv run build ;;
    esac

    popd > /dev/null
done
