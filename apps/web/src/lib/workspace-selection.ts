const selectionKey = "vigil.workspace";

export function selectedWorkspace() {
  return window.sessionStorage.getItem(selectionKey);
}

export function selectWorkspace(id: string | null) {
  if (id) window.sessionStorage.setItem(selectionKey, id);
  else window.sessionStorage.removeItem(selectionKey);
}

export function openWorkspace(id: string | null) {
  selectWorkspace(id);
  window.location.replace("/dashboard");
}
