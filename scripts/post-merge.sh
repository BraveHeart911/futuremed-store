#!/bin/bash
set -e
pnpm install --frozen-lockfile
# Schema changes require explicit owner approval; never synchronize automatically.
