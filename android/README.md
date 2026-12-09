# MonLocal Android — app nativa pendiente

> **Desde la 1.6.13 el modo «Local Teléfono» YA funciona sin app nativa**: corre dentro del navegador del teléfono (llama.cpp en WebAssembly, `src/lib/phoneLocal.ts`). Ver `docs/MODO-LOCAL.md`. Este documento queda como plan para una app Android nativa más rápida en el futuro.

## Decisión tecnológica

La arquitectura recomendada es **Kotlin + Jetpack Compose + LiteRT-LM**. La guía oficial de Google publica el artefacto Maven `com.google.ai.edge.litertlm:litertlm-android` y la API Kotlin `Engine` / `Conversation`, con envío en streaming. El proyecto LiteRT-LM oficial indica soporte Android y backends CPU/GPU/NPU según plataforma, modelo y dispositivo.

- Documentación Kotlin/Android: https://developers.google.com/edge/litert-lm/android
- Repositorio oficial: https://github.com/google-ai-edge/LiteRT-LM
- LiteRT overview: https://developers.google.com/edge/litert/overview

La guía actual de LiteRT-LM muestra `litertlm-android:latest.release`; el repositorio oficial anuncia la versión 0.20.0. Antes de crear un APK de producción se debe fijar una versión exacta y probar compatibilidad Kotlin/Gradle/Android Gradle Plugin en CI. No se usa Ollama de Windows como motor Android.

## Capas propuestas

```text
Compose UI
  ├── ChatScreen / ModelManager / Settings
  └── ViewModels (estado y cancelación)
       ├── InferenceRepository
       │    └── LiteRT-LM Engine + Conversation (CPU/GPU/NPU solo si soportado)
       ├── ModelRepository
       │    └── app-private files / descarga reanudable / SHA-256 / licencias
       ├── DeviceCapabilities
       │    └── RAM, espacio, ABI, aceleradores disponibles (sin prometer GPU/NPU)
       ├── LocalHistoryRepository
       │    └── Room; sin sincronización cloud en modo local
       └── CanonRepository
            └── paquete offline firmado/versionado con canon confirmado
```

## Ciclo de inferencia

1. Descargar o importar un archivo `.litertlm` con consentimiento explícito.
2. Verificar tamaño, SHA-256, licencia, formato y compatibilidad del dispositivo.
3. Inicializar `Engine` en `Dispatchers.IO` / background thread; no bloquear el hilo principal.
4. Crear una `Conversation` y usar streaming Kotlin.
5. Cerrar `Conversation` y `Engine` al descargar/cambiar modelo o cerrar sesión.
6. Mantener el modo local aislado: no enviar a nube ante errores; presentar el error y esperar elección explícita.

## Distribución de modelos

Los modelos pueden ser cientos de MB o varios GB. Para Android se recomienda descarga on-demand a almacenamiento privado de la app, con WorkManager para trabajos reanudables, progreso real, límites de almacenamiento y opción de borrar. Si se distribuye por Google Play, revisar Play for On-device AI / AI Packs y límites vigentes; no incrustar modelos grandes en el APK por defecto.

## Seguridad y privacidad

- Room/local files para historial y modelos; sin sincronización automática.
- Permisos mínimos; no solicitar archivos globales si Storage Access Framework basta.
- Descargas HTTPS, SHA-256 y allowlist de hosts del catálogo.
- El motor no recibe herramientas arbitrarias ni ejecuta comandos del sistema.
- Los alias Mon siguen siendo alias UI, mapeados a modelos reales verificados.
- Nunca asumir que un teléfono tiene NPU/GPU compatible; CPU es el baseline y el dispositivo debe probarse.

## Estado

No existe todavía módulo Gradle, Manifest, Kotlin, APK ni pruebas instrumentadas en este ZIP. La documentación es una decisión arquitectónica, no una implementación Android terminada.
