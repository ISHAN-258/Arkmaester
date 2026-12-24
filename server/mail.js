// Sends email through Resend (https://resend.com) when RESEND_API_KEY and MAIL_FROM are set.
export const mailReady = () => !!(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim());

export async function sendMail({ to, subject, text }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM.trim(), to: [to], subject, text }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`mail ${res.status}`);
}
