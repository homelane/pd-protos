// How a turn's texts become its reply. The model writes text between its tool calls as well as at the end; the reply is
// the last text it wrote, and what came before is working, shown with the steps (it once put "Footrest z+d exceeded
// 990 (700+400). Fix to 590 start." at the head of a reply). Kept apart from the chat view so it needs no database.

export interface Folded { text: string; progress?: string[] }

/** Adds one more text from the same turn: it becomes the reply, and the reply so far becomes a step. */
export function foldText(m: Folded, text: string | undefined | null): void {
  if (!text) return;
  if (m.text) m.progress = [...(m.progress ?? []), m.text];
  m.text = text;
}
