// Mon Videos: dirección creativa para que cada video sea distinto y enganche desde el primer segundo.
// Lógica pura y comprobable: elige un estilo de dirección que la persona no haya visto en sus últimos videos
// y arma las reglas de ritmo (gancho, tomas distintas, remate) según la duración.

export const VIDEO_LENGTHS = [8, 15] as const;
export type VideoLength = (typeof VIDEO_LENGTHS)[number];
/** Duración pedida: 8 o 15 segundos (cualquier otra cosa → 8). */
export const videoLength = (v: unknown): VideoLength => (Number(v) === 15 ? 15 : 8);

export interface Look { id: string; name: string; direction: string }
/** Estilos de dirección. Se usan solo si la persona no pidió un estilo propio. */
export const LOOKS: Look[] = [
  { id: "trailer", name: "tráiler épico", direction: "Como el tráiler de una película: tomas desde abajo que hacen ver grande al protagonista, acercamientos lentos que crecen en tensión, luz dorada o de contraluz con K.rays y K.glow, y un remate poderoso al final." },
  { id: "cuento", name: "cuento ilustrado", direction: "Como un libro de cuentos animado: colores suaves y cálidos, paneos laterales lentos como si se pasaran las páginas, formas redondeadas y un final tierno." },
  { id: "documental", name: "documental de naturaleza", direction: "Como un documental de naturaleza: un plano general amplio que presenta el lugar, luego la cámara sigue al protagonista de cerca, luz natural de la hora del día y detalles del entorno (viento, agua, partículas)." },
  { id: "videoclip", name: "videoclip", direction: "Como un videoclip: cortes con ritmo (tomas cortas que cambian a tiempo), colores intensos, la cámara se mueve con energía (zoom rápido que se frena, giros suaves) y luces que pulsan." },
  { id: "animacion3d", name: "película animada 3D", direction: "Como una película animada en 3D: volumen con degradados, sombras suaves bajo los personajes (K.shadow), luz de borde, cámara que rodea al protagonista con K.camera (pan y zoom combinados) y expresiones claras." },
  { id: "noche", name: "noche mágica", direction: "Como una escena mágica de noche: cielo profundo, brillos, luciérnagas o chispas, luces que se encienden poco a poco y un momento final donde todo brilla." },
  { id: "accion", name: "cámara de acción", direction: "Como una toma de acción: la cámara persigue al protagonista con un leve temblor (shake), movimiento rápido de izquierda a derecha, partículas de polvo o chispas y un frenazo final que muestra el logro." },
  { id: "miniatura", name: "mundo en miniatura", direction: "Como un mundo en miniatura visto desde arriba en diagonal: colores vivos y limpios, objetos pequeños y ordenados, la cámara baja poco a poco hasta el protagonista." },
  { id: "amanecer", name: "amanecer cinematográfico", direction: "Como una película que empieza al amanecer: el cielo cambia de color durante el video (K.mix entre paletas), la luz va creciendo y la cámara se eleva para mostrar el paisaje completo al final." },
  { id: "comercial", name: "comercial elegante", direction: "Como un comercial elegante: fondos limpios con degradados suaves, mucho espacio vacío, el protagonista al centro con luz de estudio, movimientos de cámara lentos y precisos y un cierre limpio." }
];

/** ¿La persona ya pidió un estilo visual? Entonces se respeta y no se sugiere otro. */
export const hasOwnStyle = (p: string) => /\b(estilo|pixel ?art|anime|acuarela|[oó]leo|c[oó]mic|cyberpunk|minimalista|realista|cartoon|caricatura|claymation|plastilina|3d|2d|retro|vintage|noir|blanco y negro|ne[oó]n|isom[eé]tric[oa]|como (un|una) (tr[aá]iler|videoclip|documental|cuento|comercial))\b/i.test(p);

/**
 * Elige un estilo distinto de los últimos que vio la persona (recent, del más nuevo al más viejo).
 * rnd es un número entre 0 y 1 (Math.random en producción; fijo en las pruebas).
 */
export function pickLook(recent: string[], rnd: number): Look {
  const seen = new Set(recent.slice(0, Math.min(4, LOOKS.length - 1)));
  const pool = LOOKS.filter(l => !seen.has(l.id));
  const list = pool.length ? pool : LOOKS;
  return list[Math.min(list.length - 1, Math.floor(Math.max(0, Math.min(0.9999, rnd)) * list.length))];
}
/** Lista de estilos recientes actualizada (el nuevo primero, sin repetir, máximo 6). */
export const rememberLook = (recent: string[], id: string) => [id, ...recent.filter(x => x !== id)].slice(0, 6);

/** Reglas de ritmo según la duración: gancho, tomas distintas y remate. */
export function pacing(seconds: VideoLength): string {
  const shots = seconds >= 15 ? "4 o 5 tomas" : "2 o 3 tomas";
  const cuts = seconds >= 15 ? "K.shots([3,6,9.5,12.5])" : "K.shots([2.6,5.4])";
  return `RITMO PARA QUE ENGANCHE (${seconds} s):
- Gancho: desde el primer cuadro ya pasa algo llamativo (algo aparece, se mueve rápido o se ilumina). Nada de empezar con un fondo quieto.
- ${shots} DISTINTAS con ${cuts} (ajusta los tiempos a la historia): cada toma cambia el encuadre (plano general, plano medio, primer plano, detalle) o el ángulo o el lugar, y cambia el movimiento de cámara. Nunca repitas la misma toma, el mismo encuadre ni el mismo movimiento dos veces seguidas.
- Algo nuevo cada 2 o 3 segundos: una acción del protagonista, un cambio de luz, partículas, un objeto que entra.
- Remate: el último segundo y medio es el momento más bonito o más fuerte (el logro, la revelación o la pose final), sin cortar a negro antes de tiempo.`;
}

/** Nota de dirección que se agrega al pedido de un video nuevo. */
export function directionNote(look: Look | null, seconds: VideoLength): string {
  return `\n\n${pacing(seconds)}${look ? `\n\nDIRECCIÓN DE ESTE VIDEO (para que no se parezca a los anteriores): ${look.name}. ${look.direction} Usa una paleta de colores propia de este estilo. Si lo que pidió la persona no encaja con este estilo, manda lo que pidió.` : ""}`;
}
