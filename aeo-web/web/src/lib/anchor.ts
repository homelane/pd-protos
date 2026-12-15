// The anchor for a question, so an answer engine (or a person) can link straight to it.
// Built from the question as written in the content (fact tokens included), so the page,
// the markdown copy and /answers.json all agree.
export const anchor = (question: string) => question.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
