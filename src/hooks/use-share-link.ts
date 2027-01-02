// Delen met een link op het scherm: wat collega's terugstuurden, en of de eigen oordelen weg zijn.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Assignment } from "@/lib/db";
import { finishRevoking, hasLink, incomingAnswers, sendAnswer, sendWaiting, type Answer, type ReplyState } from "@/lib/share-link";

const SEND_AFTER = 15_000;
const LOOK_AGAIN = 30_000;

/** Antwoorden van collega's per opdracht. Kijkt bij het openen van de app en als je erin terugkomt. */
export function useAnswers(assignments: Assignment[] | null) {
  const [answers, setAnswers] = useState<Map<number, Answer[]>>(new Map());
  const looked = useRef(0);
  const look = useCallback(async () => {
    looked.current = Date.now();
    for (const { id } of assignments ?? []) {
      if (!hasLink(id!)) continue;
      const found = await incomingAnswers(id!);
      setAnswers((prev) => new Map(prev).set(id!, found));
    }
  }, [assignments]);

  useEffect(() => { look().catch((error) => console.error("Answers error:", error)); }, [look]);
  useEffect(() => {
    sendWaiting().then(finishRevoking).catch((error) => console.error("Send waiting error:", error));
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - looked.current > LOOK_AGAIN) look().catch((error) => console.error("Answers error:", error));
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [look]);
  return answers;
}

/**
 * Stuurt de oordelen van een collega vanzelf terug: kort na de laatste keuze, en meteen als de ronde klaar is of de app uit beeld gaat.
 * change: verandert bij elke keuze. undefined: niet via een link gekregen.
 */
export function useSendAnswer(assignmentId: number | undefined, change: string, finished: boolean) {
  const [state, setState] = useState<ReplyState>();
  const send = useCallback(async () => {
    if (!assignmentId) return;
    try { setState(await sendAnswer(assignmentId)); } catch (error) {
      console.error("Send answer error:", error);
      setState("waiting");
    }
  }, [assignmentId]);

  useEffect(() => {
    if (!assignmentId) return;
    if (finished) { void send(); return; }
    const timer = setTimeout(() => void send(), SEND_AFTER);
    return () => clearTimeout(timer);
  }, [assignmentId, change, finished, send]);
  useEffect(() => {
    if (!assignmentId) return;
    const hide = () => { if (document.visibilityState === "hidden") void send(); };
    const online = () => void send();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("online", online);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("online", online); void send(); };
  }, [assignmentId, send]);
  return { state, retry: send };
}
