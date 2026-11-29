// Placeholder until Stage 2: checks whether the API server is reachable.
const app = document.querySelector<HTMLDivElement>("#app")!;
app.textContent = "F13 Quest: checking server...";

fetch("/api/health")
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((h: { espresso: boolean }) => {
    app.textContent = `F13 Quest: server reachable, Espresso key configured: ${h.espresso}`;
  })
  .catch(() => {
    app.textContent = "F13 Quest: server not reachable, built-in assets only.";
  });
