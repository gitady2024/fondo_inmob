#!/bin/bash
# =========================================================================
# SCRIPT DE DESPLIEGUE AUTOMÁTICO EN AWS LIGHTSAIL - INVERFONDO
# =========================================================================
set -e

echo "🚀 Iniciando actualización y despliegue en AWS Lightsail..."

# 1. Obtener los últimos cambios desde GitHub
echo "📥 Descargando cambios de GitHub..."
git pull origin main

# 2. Asegurar que pm2 esté disponible
if ! command -v pm2 &> /dev/null; then
    echo "⚙️ Instalando PM2 (gestor de procesos en segundo plano)..."
    sudo npm install -g pm2
fi

# 3. Iniciar o reiniciar el servidor backend de base de datos
echo "🔄 Reiniciando el servidor de Base de Datos Central..."
pm2 startOrRestart ecosystem.config.cjs || pm2 start server/index.cjs --name "inverfondo-api"
pm2 save

echo "✅ Base de datos central y API en ejecución en puerto 3001."
echo "🌐 Verificá el estado con: curl http://localhost:3001/api/health"
