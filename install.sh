#!/bin/bash
set -e

echo "Installing kilo-stats..."

# Build the project
bun install
bun run build

# Copy to a bin directory
if [ -d "$HOME/.local/bin" ]; then
    cp dist/kilo-stats "$HOME/.local/bin/"
    echo "Installed to ~/.local/bin/kilo-stats"
elif [ -d "/usr/local/bin" ]; then
    sudo cp dist/kilo-stats /usr/local/bin/
    echo "Installed to /usr/local/bin/kilo-stats"
else
    echo "Binary built at: $(pwd)/dist/kilo-stats"
    echo "Add $(pwd)/dist to your PATH or copy the binary manually"
fi

echo ""
echo "Build stats cache:"
echo "  kilo-stats --rebuild --exit"
echo ""
echo "Start TUI:"
echo "  kilo-stats"
