// Vraagt de browser de opdrachten niet zelf op te ruimen. Chrome en Safari beslissen zonder iets te tonen, Firefox vraagt het de docent.
const KEY = "bewaren-gevraagd";

/** undefined: deze browser kan het niet zeggen */
export const isKept = async (): Promise<boolean | undefined> => navigator.storage?.persisted?.().catch(() => undefined);

export const askToKeep = async (): Promise<boolean | undefined> => navigator.storage?.persist?.().catch(() => undefined);

/**
 * Roep aan zodra de docent werk bewaart, niet bij het laden: dan is een vraag van de browser te begrijpen.
 * Hooguit eens per dag: Chrome zegt soms pas ja als je de app vaker gebruikt, en Firefox mag niet blijven vragen.
 */
export async function keepWork() {
  const today = new Date().toDateString();
  if (localStorage.getItem(KEY) === today || await isKept()) return;
  try { localStorage.setItem(KEY, today); } catch { /* vol: dan liever vaker vragen dan nooit */ }
  await askToKeep();
}
