// Mon Duet: la IA integrada tipo asistente personal (su forma de trabajar vive en el servidor: server/agents.ts).
export const MON_DUET_ID = "monDuet";
export const MON_DUET_AGENT = {
  id: MON_DUET_ID, name: "Mon Duet", emoji: "💼", color: "#7c5cff",
  description: "Tu asistente personal: anota tus pendientes, te recuerda a tiempo, organiza tu día, recuerda lo que le cuentas y reparte el trabajo largo entre tus Mínimons, que lo hacen solos mientras tú sigues con lo tuyo.",
  starters: [
    "¿Qué tengo pendiente y por dónde empiezo?",
    "Arma mi plan de mañana por bloques de hora",
    "Pásale a Canela: escribe un mensaje para pedir permiso el viernes",
    "Divide entre mis Mínimons: prepara una fiesta de cumpleaños sencilla"
  ]
};
