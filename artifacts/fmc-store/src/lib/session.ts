export function getSessionId(): string {
  let sessionId = localStorage.getItem('fmc_session_id');
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    localStorage.setItem('fmc_session_id', sessionId);
  }
  return sessionId;
}
