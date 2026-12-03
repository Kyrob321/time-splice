#!/bin/sh
# Publish game/ to the gh-pages branch (GitHub Pages serves it).
cd "$(dirname "$0")/.." && git push origin main && git subtree push --prefix game origin gh-pages
