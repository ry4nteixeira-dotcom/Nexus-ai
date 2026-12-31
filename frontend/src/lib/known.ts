/** Lembra só que este navegador já entrou em uma conta, para "/" não mostrar a apresentação. */
const KEY = "nexus:conta";

export function hasAccount() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function rememberAccount() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* armazenamento bloqueado: a apresentação aparece de novo, sem prejuízo */
  }
}
export function forgetAccount() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* idem */
  }
}
