#!/bin/bash

echo "🚀 Starting MCP Server Playground..."

# Build MCP server
npm run build || exit 1

# Install playground dependencies if needed
[ ! -d "playground/node_modules" ] && (cd playground && npm install)

echo "✅ Starting playground on http://localhost:3000"
echo "⏹️  Press Ctrl+C to stop"

# Start playground
cd playground && npm run dev