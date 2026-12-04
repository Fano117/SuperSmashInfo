#!/usr/bin/env node

/**
 * Script de sincronización de dependencias para Expo
 * Actualiza package-lock.json para que esté sincronizado con package.json
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const root = process.cwd();
const packageJsonPath = path.join(root, "package.json");
const packageLockPath = path.join(root, "package-lock.json");

console.log("🔧 Iniciando sincronización de dependencias...\n");

// Primero verificamos el estado actual
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const packageLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));

console.log("Estado actual:");
console.log(`  - package.json: ${Object.keys(packageJson.dependencies).length} dependencias`);
console.log(`  - package-lock.json: ${Object.keys(packageLock.dependencies ? packageLock.dependencies : {}).length} dependencias`);

// Ejecutar npm install para sincronizar
console.log("\n🔄 Ejecutando 'npm install' para sincronizar...\n");

try {
    execSync("npm install", { stdio: "inherit" });
    console.log("\n✅ 'npm install' completado exitosamente");
    
    // Verificar que el lock file se actualizó
    const nuevoLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
    const nuevasDep = Object.keys(nuevoLock.dependencies || {}).filter(
        k => !Object.keys(packageLock.dependencies || {}).includes(k)
    );
    
    if (nuevasDep.length > 0) {
        console.log(`\n📦 ${nuevasDep.length} dependencias nuevas añadidas`);
    }
    
    console.log("\n🟡 Proyecto sincronizado y listo para build");
    process.exit(0);
    
} catch (error) {
    console.error("\n❌ Error durante la sincronización:");
    console.error(error.message);
    process.exit(1);
}