import type { Timestamp } from "firebase/firestore";

export type PlanId = "free" | "pro" | "coding" | "max";
export type PaymentStatus = "pending" | "confirmed" | "rejected";
export type KnowledgeStatus = "canon" | "theory" | "pending";

export interface Plan { id: PlanId; name: string; monthlyPriceQ: number; models: string[]; features: string[] }

export interface UserProfile {
  displayName?: string; username?: string; photoURL?: string; email?: string;
  plan?: PlanId; planExpiresAt?: Timestamp | null; compPlan?: PlanId; compExpiresAt?: Timestamp | null; suspended?: boolean;
  familyOwnerUid?: string; familyExpiresAt?: Timestamp | null;
  settings?: { theme?: "system" | "dark" | "light" }; unlimited?: boolean; role?: "admin";
  /** Personalización de Mon IA: cómo te llama, a qué te dedicas, qué debe saber y cómo responderte. */
  personal?: { on?: boolean; nickname?: string; work?: string; about?: string; style?: string };
}
export interface Attachment { name: string; url: string; type: string; size: number; kind: "image" | "audio" | "video" | "file" }
export interface Takeover { by: string; sinceMs: number; heartbeatMs: number }
export interface ChatMeta { id: string; title: string; updatedAt?: Timestamp; model?: string; takeover?: Takeover | null; agentId?: string; agentName?: string; agentEmoji?: string; duetChannelId?: string; duetChannelName?: string; /** Monlearns activos en la conversación. */ learns?: string[];
  /** Mon Background: la IA sigue escribiendo en el servidor (aunque se cierre la pestaña). */ working?: { since: number; atMs: number; status: string; text: string }; stopReq?: number;
  /** Rutina de Mon Duet: hay una respuesta nueva sin leer. */ routineId?: string; routineUnread?: boolean;
  /** Chat temporal: no sale en el historial, no usa la memoria y se borra al salir. */ temporary?: boolean }
export interface ChatMessage {
  id: string; role: "user" | "assistant"; content: string;
  provider?: string; model?: string; partial?: boolean;
  /** Monlearns que se usaron, modelo que eligió el Smart Router en lugar del elegido, y si se corrigió a mano. */
  learns?: string[]; routedFrom?: string; edited?: boolean; continued?: boolean;
  /** Escrito por una persona del equipo (modo operador), no por la IA. */
  human?: boolean; monModel?: string; fallbackFrom?: string; createdAt?: Timestamp;
  /** Imagen adjunta por el usuario (data URL comprimida). */
  image?: string;
  /** Imágenes asociadas a entradas de la enciclopedia, mostradas junto a la respuesta. */
  images?: string[];
  /** Fotos de la enciclopedia que la IA no colocó en el texto: se muestran al final con el nombre de su ficha. */
  kbImages?: { url: string; name: string; caption?: string }[];
  /** Imagen generada por Mon Pics, referenciada desde users/{uid}/pics. */
  generatedPicId?: string;
  /** Fotos, audio, video o archivos que envió una persona del equipo (modo operador). */
  attachments?: Attachment[];
  /** Mensaje de //learn//: propuesta para la enciclopedia. */
  kind?: "learn"; proposalId?: string;
  /** Mon Duet: siguientes pasos sugeridos y lo que anotó o recordó con esta respuesta. */
  duetNext?: string[]; duetChanges?: { added: string[]; done: string[]; remembered: string[]; forgotten: string[] };
  /** Mon Duet propone crear un canal para este tema (la persona decide con un botón). */
  duetProposeChannel?: { name: string; emoji: string };
  /** Conectores: acciones que la IA preparó (enviar, crear…) y que la persona confirma con un botón. */
  connectorActions?: ConnectorAction[];
  /** Historial de pasos: qué hizo Mon IA para esta respuesta (ms desde que empezó). */
  steps?: { t: string; ms: number }[];
  /** Mon Sources: páginas usadas para la respuesta, numeradas como las citas [1], [2]. */
  sources?: { n: number; title: string; url: string }[];
  /** Mon Memoria: lo que recordó u olvidó con esta respuesta (se puede deshacer). */
  memoryChanges?: { added: { id: string; text: string }[]; removed: { id: string; text: string }[] };
  /** Rutinas de Mon Duet creadas con esta respuesta. */
  routinesAdded?: { id: string; text: string; time: string; repeat: string; nextMs: number }[];
  /** Encargos que Mon Duet les pasó a los Mínimons en esta respuesta. */
  minimonJobs?: { id: string; minimonId: string; name: string; text: string }[];
  /** Versiones anteriores del artefacto de este mensaje. */
  artifactVersions?: { content: string; atMs: number; note?: string }[];
  /** Mensaje que abrió una rutina programada. */
  routine?: boolean;
}
export interface ConnectorAction { c: string; a: string; name: string; label: string; summary: string; status?: "running" | "done" | "failed"; runningAt?: number; result?: string; error?: string }
export type DuetRepeat = "daily" | "weekdays" | "weekly" | "monthly";
export interface DuetTask { id: string; text: string; dueMs?: number; done: boolean; createdMs: number; doneMs?: number; channelId?: string; important?: boolean; repeat?: DuetRepeat }
export interface DuetFact { id: string; text: string; createdMs: number; channelId?: string }
export interface DuetChannel { id: string; name: string; emoji: string; createdMs: number }
export interface DuetState { tasks: DuetTask[]; facts: DuetFact[]; channels: DuetChannel[] }
export interface ManualPaymentRequest {
  id: string; uid: string; requestedPlan: Exclude<PlanId, "free">; amountQ: number; status: PaymentStatus;
  createdAt?: Timestamp; paymentReference?: string; reviewNote?: string; isFamily?: boolean; familyUids?: string[];
}
export interface ProviderDoc {
  id: string; name: string; baseUrl: string; capability: string; enabled: boolean; freeTierConfirmed: boolean;
  requiresBilling: boolean; limits: { rpm?: number; rpd?: number; tpd?: number; rpmo?: number }; status: string; models: string[];
  /** Solo estos modelos son gratis (p. ej. los Flash de Z.ai); el cupo puede ser de toda la cuenta (pooledQuota). */
  freeModels?: string[]; pooledQuota?: boolean; modelLimits?: Record<string, { rpm?: number; rpd?: number; tpd?: number; rpmo?: number }>;
  restrictions: string; freeLimitNote: string; lastFreeTermsCheckAt?: Timestamp | null; lastModelCheckAt?: Timestamp | null; cooldownUntilMs?: number | null; modelCooldowns?: Record<string, number> | null; modelFails?: Record<string, { n?: number; atMs?: number }> | null;
  lastError?: { status: number; modelId: string; atMs: number; message: string } | null;
}
export interface Route { providerId: string; modelId: string; supportsVision?: boolean }
export type GameStatus = "released" | "beta" | "in_dev";
export interface Game {
  id: string; title: string; tagline: string; description: string; genres: string[]; platforms: string[];
  players: string; ageRating: string; duration: string; status: GameStatus; playUrl: string; coverUrl: string;
  featured: boolean; published: boolean; order: number;
}
export interface UsageSummary {
  day: number; perDay: number; month: number; perMonth: number; unlimited: boolean; left: number; resetAtMs: number; level: "ok" | "near" | "last" | "out";
}
export interface MyUsage {
  usage?: UsageSummary;
  plan: PlanId; planExpiresAtMs: number | null; unlimited?: boolean; guestLeft?: number; demo?: boolean; supportMember?: boolean; messagesToday: number; messagesThisMonth: number; models: string[];
  imagesToday?: number; imageLimit?: number; family?: { ownerUid: string; members: string[]; plan: PlanId; isOwner: boolean };
  limits: { messagesPerDay: number; messagesPerMonth: number; maxInputChars: number; maxOutputTokens: number; unlimitedMessages?: boolean; imagesPerDay?: number };
}
