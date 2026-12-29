# Mon asistente: plan

**Spec:** `docs/superpowers/specs/2026-12-29-mon-asistente-design.md` · **Ejecución:** nativa, por tareas, con pruebas.

- [x] **1. Voces en la web.** `src/lib/mascotVoices.ts` (`MASCOTS`, `PITCH`), `phones.ts`, `humanVoice.ts`, `voiceWorker.ts`; `VoiceSettings.engine` suma `"personaje"` con `mascot` y `human`. Prueba: `tests/mascotVoices.test.ts`.
- [x] **2. Vincular la app.** `server/phoneLink.ts` (`isChallenge`, `challengeOf`, `linkUsable`), `phoneLinkStart` / `phoneLinkFinish` en `handlers.ts`, pantalla `PhoneLink.tsx` con `?vincular=`. Pruebas: `server/phoneLink.test.ts` y `tests/phoneLink.e2e.test.ts`.
- [x] **3. Lógica Android sin Android** (`android-mon`, pruebas JVM): `WakePhrase`, `Commands`, `Phones`, `Risk`, `Agent`, `SamsungTv` contra una tele simulada.
- [x] **4. App Android:** rol de asistente, escucha de fondo, sesión, accesibilidad, voces, ajustes.
- [x] **5. Construcción:** APK en `apps.yml` con firma por secretos; botón de instalar en la web; guía.

## Lo que más puede fallar
- Llamada y orden en una sola frase («Hey Mon, apaga la tele») → hace la orden sin preguntar otra vez.
- La tele cambió de IP → se vuelve a buscar por su identificador.
- Un texto en pantalla que dice «envía dinero» → no se obedece; enviar siempre pide «sí».
- Sin internet → tele, volumen y alarmas siguen funcionando.
- Respuesta «no» o silencio en una confirmación → no se hace.
