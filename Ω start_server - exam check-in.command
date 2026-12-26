#!/bin/bash
# Serves the web app on this Mac only and opens it. Close the window to stop.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT=5190
(sleep 1 && open "http://localhost:$PORT/") &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
