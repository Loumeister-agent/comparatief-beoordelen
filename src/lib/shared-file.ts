// Delen met een collega: wie een bestand zonder oordelen opent, stuurt later zijn oordelen terug.

const key = (assignmentId: number) => `terugsturen-${assignmentId}`;

export const markReceived = (assignmentId: number) => localStorage.setItem(key(assignmentId), "ja");
export const isReceived = (assignmentId: number) => localStorage.getItem(key(assignmentId)) !== null;

export const SHARE_TOAST = {
  title: "Bestand voor je collega staat bij je downloads",
  description: "Stuur het per mail of Teams. Je collega opent de app en kiest 'Bestand openen'. Er staan geen oordelen in.",
  duration: 15000,
};

export const SEND_BACK_TOAST = {
  title: "Bestand met je oordelen staat bij je downloads",
  description: "Stuur het per mail of Teams terug naar je collega.",
  duration: 15000,
};
