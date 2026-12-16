# Mon Dive — Mon IA ve tu pantalla mientras hablas con ella

## Qué hace (v1)
- Abres el **modo voz** (icono de ondas junto al chat) y tocas el botón de la **pantalla** (arriba).
- El navegador te pregunta qué compartir (pantalla completa, ventana o pestaña).
- Cada vez que hablas, Mon IA recibe **una captura** de ese momento junto con tu pregunta y te responde con voz, guiándote paso a paso.
- No se graba video ni se guarda nada aparte de la captura que va en tu mensaje del chat.

## Qué necesitas (y dónde)
- **Una computadora** con **Chrome o Edge** (también Firefox/Safari de escritorio). **No se instala nada.**
- En celular **no funciona**: los navegadores móviles no permiten compartir pantalla. Mon IA lo explica dentro de la app.
- Un modelo de la nube con visión en tu plan (el mismo que ya lee fotos).

## Fase 2 · Control del ratón y teclado (solo Windows, con MonLocal)
- Botón del **cursor** en el modo voz. Necesitas **MonLocal 0.4** abierto en tu PC y esta web permitida en MonLocal (el mismo paso que ya usas para el modo Local).
- Al activarlo, **MonLocal abre un diálogo propio** y tú aceptas ahí, frente al equipo. La web no puede aceptar por ti. Dura **10 minutos**, máximo 300 acciones (y 20 pasos por sesión en la web).
- **Parar siempre**: atajo global **Ctrl+Alt+Esc**, botón Parar en el modo voz, o cerrar MonLocal. Si el atajo no se puede registrar (otro programa lo usa), el control **no se activa**.
- Una barra roja arriba de la pantalla avisa mientras haya control. Mon marca en tu pantalla real el punto donde va a hacer clic.
- **Cada acción se aprueba**: Mon propone una (clic, doble clic, clic derecho, escribir, tecla, desplazar), tú tocas Aprobar u Omitir, MonLocal la ejecuta y Mon recibe una captura nueva para decidir el siguiente paso.
- Bloqueado: teclas Windows, Alt+F4, Ctrl+Alt+Supr, textos de más de 500 caracteres. Mon tiene instrucciones de no escribir contraseñas ni datos de tarjeta, y de preguntar antes de borrar, enviar o pagar.
- Ve y controla solo la **pantalla principal**. Con varias pantallas, mueve lo que quieras manejar a la principal.
- ⚠️ Escrito sin probar en un Windows real (aquí no hay uno): prueba clic, escribir, teclas y Ctrl+Alt+Esc antes de publicar.

## Fase 3 · Modo autónomo (dentro del control)
- Casilla **Modo autónomo** en la tarjeta de control (apagada al empezar cada sesión). Mon hace una acción, mira la pantalla nueva y sigue sola, sin que toques Aprobar.
- **Siempre te pregunta** cuando: Mon marca la acción como delicada ([[confirmar]]), la revisión propia de la app detecta algo delicado (botones como Enviar, Pagar, Eliminar, Publicar, Instalar, Cerrar sesión; atajos como Supr o Ctrl+W; textos que parecen contraseña o tarjeta), repite lo mismo, o llevan **8 pasos seguidos**.
- Si la pantalla no cambió tras una acción, Mon lo sabe. Tope de **30 pasos** por sesión; una acción fallida apaga el modo autónomo.
- Detener ya: Ctrl+Alt+Esc, **Parar**, o **Pausar autónomo**.
- ⚠️ Sin probar en un Windows real ni con el modelo en vivo: Mon puede equivocarse al ubicar clics. Pruébalo primero con tareas inofensivas (abrir el Bloc de notas y escribir).

## Fase 4 · Mon Chrome (extensión para Chrome)

- La extensión `monchrome/` permite elegir una pestaña web de la misma ventana, capturarla y leer sus textos/controles visibles.
- Mon puede proponer clic, escritura en un campo ordinario, tecla segura y scroll. Cada acción requiere aprobación, salvo el modo autónomo que mantiene confirmaciones de riesgo y puntos de control.
- Sesión de 10 minutos, máximo 30 pasos automáticos por sesión y atajo de emergencia `Ctrl+Shift+Y`.
- Requiere instalar la extensión desde `chrome://extensions` y configurar el origen HTTPS exacto de Mon IA. Guía: `docs/MON-CHROME.md`.
- ⚠️ Implementada en código, pero sin probar todavía en Chrome real. Revisa siempre la pestaña antes de aprobar.

## Lo que NO hace todavía
Controlar Windows fuera del navegador mediante Mon Chrome, Mac/Linux y teléfono Android. La futura fase 5 de Android requerirá una app nativa con servicio de accesibilidad y permisos limitados; aún no está implementada en este ZIP.

## Voz más rápida (cambios incluidos)
- **Dictado rápido**: mientras grabas, el navegador escribe en vivo; si Whisper tarda más de ~1,2 s, se usa ese texto. Whisper sigue mandando cuando llega a tiempo (más exacto).
- **Modo voz**: corta tu turno tras 0,9 s de silencio (antes 1,3 s), empieza a hablar desde la primera coma de la respuesta y, con la voz de la nube, el primer bloque es corto y prepara el siguiente mientras suena el actual.

## Configurar todo por mí (Configuración → Modos de IA)
- **Local Computadora**: revisa MonLocal y Ollama, inicia el motor, elige el modelo gratis (Apache-2.0) que cabe en tu RAM y disco, lo descarga y lo deja elegido. Si falta MonLocal u Ollama, te dice qué instalar y dónde.
- **Local Teléfono**: elige el modelo según tu teléfono, lo descarga, lo deja elegido y lo prueba.
- No cuesta nada ni pide tarjeta.
