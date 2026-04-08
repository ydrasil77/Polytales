#!/bin/bash

# Configuration
REMOTE_USER="darkwoods"
REMOTE_HOST="192.168.68.73"
REMOTE_DIR="/home/darkwoods/Polytales"
REMOTE_PASS="Super8th!"

echo "🚀 Starting Deployment to $REMOTE_HOST..."

# Require sshpass for non-interactive auth
if ! command -v sshpass &> /dev/null; then
    echo "Installing sshpass..."
    sudo apt-get install -y sshpass 2>/dev/null || sudo yum install -y sshpass 2>/dev/null || brew install hudochenkov/sshpass/sshpass 2>/dev/null
fi

SSH_OPTS="-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null"

# Check connectivity
if ! ping -c 1 $REMOTE_HOST > /dev/null 2>&1; then
    echo "❌ Error: Server $REMOTE_HOST is not reachable."
    exit 1
fi

echo "📦 Syncing files to server..."
sshpass -p "$REMOTE_PASS" rsync -avz $SSH_OPTS \
    --exclude 'node_modules' \
    --exclude '.next' \
    --exclude '.git' \
    --exclude 'prisma/dev.db' \
    ./ $REMOTE_USER@$REMOTE_HOST:$REMOTE_DIR

echo "🐳 Running Docker Compose on server..."
sshpass -p "$REMOTE_PASS" ssh $SSH_OPTS $REMOTE_USER@$REMOTE_HOST << EOF
    cd $REMOTE_DIR

    echo "Verifying Docker installation..."
    if ! command -v docker &> /dev/null; then
        echo "❌ Docker not found on server. Please install it."
        exit 1
    fi
    
    # Ensure persistent directories exist
    mkdir -p public/uploads public/sounds prisma
    
    echo "Starting containers..."
    docker compose up -d --build
    
    echo "✅ Platform is now LIVE on Port 3001"
    docker ps | grep polytales
EOF

echo "🎉 Deployment Complete!"
echo "Navigate to http://$REMOTE_HOST:3002 to start your adventure."
