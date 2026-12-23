#!/usr/bin/env -S bash -e

clear

for img in backend frontend; do
    pushd $img > /dev/null

    case "$img" in
        backend)
            uv run docs --skip-clear
            echo
            ;;
        frontend)
            bun docs:skipclear
            ;;
    esac

    popd > /dev/null
done
