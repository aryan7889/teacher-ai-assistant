/** What the assistant says first. Sent with the call, because Sarvam sends no caption for a greeting set in the dashboard. */
export type CallKind = "outgoing" | "incoming" | "enquiry";

export function greeting(kind: CallKind, language: "English" | "Hindi", name: string, institute = "") {
  const hindi = language === "Hindi";
  if (kind === "outgoing") {
    return hindi
      ? `नमस्ते, मैं आपके बच्चे के क्लास टीचर का AI असिस्टेंट हूँ। क्या मेरी बात ${name} से हो रही है?`
      : `Hello, I'm an AI assistant calling for your child's class teacher. Am I speaking with ${name}?`;
  }
  if (kind === "incoming") {
    return hindi
      ? `नमस्ते ${name}, मैं क्लास टीचर का AI असिस्टेंट हूँ। आप क्या जानना चाहेंगे?`
      : `Hello ${name}, I'm the class teacher's AI assistant. What would you like to know?`;
  }
  return hindi
    ? `नमस्ते ${name}, मैं ${institute} का AI असिस्टेंट हूँ। आप क्या जानना चाहेंगे?`
    : `Hello ${name}, I'm the AI assistant of ${institute}. What would you like to know?`;
}
