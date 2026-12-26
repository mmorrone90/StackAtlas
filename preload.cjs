const { contextBridge, ipcRenderer } = require("electron");
function subscribe(channel) {
  return (fn) => {
    const handler = (_, value) => fn(value);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  };
}
contextBridge.exposeInMainWorld("atlas", {
  ...Object.fromEntries(
    [
      "load",
      "save",
      "scan",
      "mail",
      "cloud",
      "connect",
      "detect",
      "account",
      "serviceAction",
      "connectImap",
      "connectService",
      "clear",
      "guide",
      "githubStart",
      "githubCancel",
      "githubCopy",
      "cloudConnect",
      "cloudCancel",
    ].map((n) => [n, (args) => ipcRenderer.invoke(n, args)]),
  ),
  onAccounts: subscribe("accounts"),
  onServices: subscribe("services"),
  onProjects: subscribe("projects"),
  onIncoming: subscribe("incoming"),
  onGitHub: subscribe("github"),
});
