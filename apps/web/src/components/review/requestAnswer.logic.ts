import type { PendingUserInputAnswer } from "@t3tools/client-runtime/state/pending-user-input";
import type { ThreadUserInputQuestion } from "@t3tools/client-runtime/state/thread-requests";

/** A question the card has no control for: nothing to pick and no text allowed. */
export function questionNeedsChat(question: ThreadUserInputQuestion): boolean {
  return question.options.length === 0 && question.allowCustomAnswer === false;
}

/** What was sent, in the labels the user saw, for the receipt. */
export function summarizeAnswers(
  questions: ReadonlyArray<ThreadUserInputQuestion>,
  answers: Readonly<Record<string, PendingUserInputAnswer>>,
): string {
  const parts: string[] = [];
  for (const question of questions) {
    if (!Object.hasOwn(answers, question.id)) continue;
    const answer = answers[question.id]!;
    const values = typeof answer === "string" ? [answer] : answer;
    const labels = values.map(
      (value) =>
        question.options.find((option) => (option.value ?? option.label) === value)?.label ?? value,
    );
    const text = labels.join(", ").trim();
    if (text !== "") parts.push(text);
  }
  return parts.join(" · ");
}
