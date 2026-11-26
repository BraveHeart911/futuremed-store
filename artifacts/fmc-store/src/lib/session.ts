export function getSessionId(): string {
  if(window.location.pathname.includes("/admin/store-preview"))return "preview-disabled";
  let sessionId = localStorage.getItem('fmc_session_id');
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    localStorage.setItem('fmc_session_id', sessionId);
  }
  return sessionId;
}
