/** Status of the most recent turn in a funder's report conversation. */
export function reportQuestionStatus(latestMessage?: { fromFunder: boolean }) {
  if (!latestMessage) return "none";
  return latestMessage.fromFunder ? "awaiting_reply" : "reply_available";
}
