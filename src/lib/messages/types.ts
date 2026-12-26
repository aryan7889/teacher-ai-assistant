export const messageTypes = ["fee", "extra_class", "general"] as const;
export type MessageType = (typeof messageTypes)[number];

/** Short enough to fit in a call together with feedback. */
export const MAX_MESSAGE = 300;
/** Sarvam's limit for one dictated clip. */
export const MAX_DICTATION_SECONDS = 30;

export type NewMessage = { text: string; type: MessageType; dueAt: string | null; studentIds: number[] };
export type SchoolMessage = NewMessage & { id: number; status: "draft" | "approved"; createdAt: string };
/** With how many parents it is for, and how many have heard it. */
export type SentMessage = SchoolMessage & { students: string[]; parents: number; heard: number };
