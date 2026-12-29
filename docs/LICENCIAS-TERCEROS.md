# Componentes de terceros y licencias

| Componente | Uso en Mon IA | Procedencia/licencia |
|---|---|---|
| Electron | Ventana de escritorio MonLocal | Proyecto Electron; licencia MIT. No se presenta como desarrollo de Clan Peluche. |
| Ollama | Motor local Windows | Proyecto externo; revisar licencia vigente en su repositorio y términos del instalador. No se redistribuye con MonLocal. |
| Modelos descargados | Pesos de IA | Cada modelo tiene licencia propia. Verificar licencia, atribución, uso comercial y restricciones antes de descargar; el motor no determina la licencia del modelo. |
| Arduino CLI 1.6.0 | Compilar, cargar, cores, bibliotecas y monitor serial | Proyecto oficial Arduino CLI; GPL-3.0-or-later. MonLocal descarga la publicación oficial y verifica SHA-256; no la incorpora al instalador MonLocal. Fuente: https://github.com/arduino/arduino-cli |
| Arduino IDE | Entorno opcional de usuario | Software oficial Arduino; no se redistribuye desde MonLocal. |
| CodeMirror 6 | Editor de sketches | Proyecto CodeMirror; licencia MIT. |
| Firebase | Auth, Firestore, Storage/backend existente | Servicio y SDK de Google/Firebase; sujetos a sus términos. |
| wllama (llama.cpp en WebAssembly) | Motor del modo Local Teléfono, dentro del navegador | Xuan Son Nguyen; licencia MIT. Incluye llama.cpp (MIT). |
| Qwen2.5 0.5B / 1.5B Instruct (GGUF) | Modelos del modo Local Teléfono (se descargan desde Hugging Face, no van en la app) | Alibaba Qwen; Apache-2.0. |
| LiteRT-LM (Android futuro) | Motor local Android propuesto | Proyecto Google AI Edge, Apache-2.0 según repositorio oficial. Aún no se integra en el APK. |
| Vosk y modelo `vosk-model-small-es-0.42` | «Hey Mon» y dictado sin internet en la app de Android | Alpha Cephei; Apache-2.0. |
| Piper `es_MX-claude-high` | Voz humana (se descarga desde Hugging Face) | Proyecto Piper voices; Apache-2.0. |
| ONNX Runtime | Ejecuta la voz humana | Microsoft; MIT. |
| OkHttp | Conexión con la tele y con Mon IA en Android | Square; Apache-2.0. |

El nombre MonLocal, la integración y la interfaz son parte de Mon IA. Los motores, IDE, herramientas y modelos de terceros conservan sus autores y licencias originales.
