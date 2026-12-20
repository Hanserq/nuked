export function signals(text: string) {
  const reasons = [];
  if (/[\w.+-]{1,64}@[\w.-]{1,190}\.[a-z]{2,20}\b/i.test(text))
    reasons.push("Possible email address");
  if (/(?:\+?\d[ ().-]?){9,14}\d\b/.test(text))
    reasons.push("Possible phone number");
  if (/\b(?:my address is|i live at|mi dirección es|vivo en)\b/i.test(text))
    reasons.push("Possible location disclosure");
  return reasons;
}
