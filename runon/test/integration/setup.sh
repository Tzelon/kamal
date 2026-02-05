#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "🐳 Building and starting SSH test server..."
docker compose build --quiet 2>/dev/null || docker compose build
docker compose up -d

echo "⏳ Waiting for SSH server to be ready..."
sleep 2

for i in {1..30}; do
    if docker compose exec -T ssh-server sh -c "echo ready" > /dev/null 2>&1; then
        echo "   SSH server is ready!"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "   Timeout waiting for SSH server"
        exit 1
    fi
    sleep 1
done

echo ""
echo "✅ Integration test environment ready!"
echo ""
echo "Connection details:"
echo "   Host: localhost"
echo "   Port: 2222"
echo "   User: testuser"
echo "   Password: testpass"
echo ""
echo "To run integration tests:"
echo "   bun run test:integration"
echo ""
echo "To stop the server:"
echo "   bun run test:integration:teardown"
