// Phone co-op (filled in by the co-op build step). API used by main.js:
// count() -> connected phone players, polls(camYaw) -> array of commands (one per phone), openLobby(root, back)
export const count = () => 0;
export const polls = () => [];
export function openLobby(root, back) {
  root.hidden = false;
  root.innerHTML = `<div class="ui-panel"><h2>2 players</h2><p>Phone controllers are coming in the next build.</p><button class="btn primary" data-a="back">Back</button></div>`;
  root.querySelector('[data-a=back]').onclick = back;
}
