#!/bin/sh
# Start the local ComfyUI server used by `npm run art:generate` and the Krita AI plugin.
# Set COMFYUI_DIR if ComfyUI isn't in ~/ComfyUI.
DIR="${COMFYUI_DIR:-$HOME/ComfyUI}"
if [ ! -f "$DIR/main.py" ]; then
  echo "ComfyUI not found in $DIR. See docs/ART_PIPELINE.md for setup." >&2
  exit 1
fi
cd "$DIR" && exec .venv/bin/python main.py --listen 127.0.0.1 --port 8188 "$@"
