#!/usr/bin/env node

/**
 * Script de verificación de dependencias para Expo
 * Verifica que package.json y package-lock.json estén sincronizados
 * y que la versión de SDK coincida entre app.json y package.json
 */

const fs = require("fs");
const path = require("path");

const root = process.cwd();
const packageJsonPath = path.join(root, "package.json");
const packageLockPath = path.join(root, "package-lock.json");
const appJsonPath = path.join(root, "app.json");

let errores = [];
let advertencias = [];

// 1. Verificar que existan los archivos necesarios
console.log("🔍 Verificando archivos de dependencias...\n");

if (!fs.existsSync(packageJsonPath)) {
    errores.push("❌ No se encontró package.json");
} else {
    console.log("✅ package.json encontrado");
}

if (!fs.existsSync(packageLockPath)) {
    errores.push("❌ No se encontró package-lock.json");
} else {
    console.log("✅ package-lock.json encontrado");
}

if (!fs.existsSync(appJsonPath)) {
    errores.push("❌ No se encontró app.json");
} else {
    console.log("✅ app.json encontrado");
}

// 2. Verificar sincronización de package.json y package-lock.json
console.log("\n🔗 Verificando sincronización de lock file...\n");

if (fs.existsSync(packageJsonPath) && fs.existsSync(packageLockPath)) {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    const packageLock = JSON.parse(fs.readFileSync(packageLockPath, "utf8"));
    
    // Verificar que las dependencias principales estén en el lock file
    const depsPrincipales = ["expo", "expo-router", "expo-constants"];
    let sync = true;
    
    for (const dep of depsPrincipales) {
        const versionPackageJson = packageJson.dependencies[dep];
        const versionLock = packageLock.dependencies ? packageLock.dependencies[dep] : null;
        
        if (!versionLock) {
            errores.push(`❌ ${dep} falta en package-lock.json`);
            sync = false;
        } else if (versionLock.version !== versionPackageJson) {
            // Permitir pequeñas diferencias en versiones pre-release con ~
            const versionLockBase = versionLock.version.split("-")[0];
            const versionPackageBase = versionPackageJson.split("-")[0];
            if (versionLockBase !== versionPackageBase) {
                errores.push(`❌ versión de ${dep} desincronizada: package.json tiene "${versionPackageJson}", lock file tiene "${versionLock.version}"`);
                sync = false;
            }
        }
    }
    
    if (sync) {
        console.log("✅ package.json y package-lock.json están sincronizados");
    }
}

// 3. Verificar consistencia de SDK version
console.log("\n📱 Verificando versión de SDK Expo...\n");

if (fs.existsSync(appJsonPath) && fs.existsSync(packageJsonPath)) {
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    
    const sdkAppJson = appJson.expo?.sdkVersion;
    const versionExpoPackage = packageJson.dependencies?.expo;
    
    if (sdkAppJson && versionExpoPackage) {
        // Extraer números de versión para comparar
        const sdkNum = sdkAppJson.replace("S", "").replace(".", "");
        const expoNum = versionExpoPackage.replace("~", "").replace(".", "").split(".")[0];
        
        // SDK 58.x debería tener expo ~58.x
        if (sdkAppJson.startsWith("58")) {
            if (!versionExpoPackage.startsWith("~58")) {
                errores.push(`❌ SDK ${sdkAppJson} en app.json pero expo "${versionExpoPackage}" en package.json no coincide`);
            } else {
                console.log(`✅ SDK ${sdkAppJson} en app.json coincide con expo "${versionExpoPackage}" en package.json`);
            }
        }
    }
}

// 4. Verificar scripts críticos
console.log("\n⚙️ Verificando scripts críticos...\n");

const packageJsonScripts = JSON.parse(fs.readFileSync(packageJsonPath, "utf8")).scripts;
const scriptsCriticos = ["start", "android", "ios", "web", "lint"];

let scriptsOk = true;
for (const script of scriptsCriticos) {
    if (packageJsonScripts[script]) {
        console.log(`✅ Script "${script}" disponible`);
    } else {
        advertencias.push(`⚠️ Script "${script}" faltando`);
        scriptsOk = false;
    }
}

if (scriptsOk) {
    console.log("✅ Todos los scripts críticos están disponibles");
}

// Resumen final
console.log("\n" + "=".repeat(50));
if (errores.length > 0) {
    console.log("❌ ERRORES ENCONTRADOS:");
    errores.forEach(e => console.log(e));
} else {
    console.log("✅ ¡TODAS LAS VERIFICACIONES PASARON!");
}

if (advertencias.length > 0) {
    console.log("\n⚠️ ADVERTENCIAS:");
    advertencias.forEach(a => console.log(a));
}

if (errores.length === 0 && advertencias.length === 0) {
    console.log("\n🟢 Proyecto listo para build");
} else {
    console.log("\n🔧 Corrección necesaria antes de build");
}

process.exit(errores.length > 0 ? 1 : 0);