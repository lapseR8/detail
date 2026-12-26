const { contextBridge, ipcRenderer } = require('electron');

// Minimal, read/write-only bridge to the renderer — no direct filesystem or
// Node access, per contextIsolation + sandbox best practice.
contextBridge.exposeInMainWorld('scheduleAPI', {
  load: () => ipcRenderer.invoke('schedule:load'),
  save: (data) => ipcRenderer.invoke('schedule:save', data)
});

// Fully separate bridge for Team mode's data — own IPC channels, own file on
// disk (see main.js), zero overlap with the single-employee scheduleAPI above.
contextBridge.exposeInMainWorld('teamScheduleAPI', {
  load: () => ipcRenderer.invoke('teamSchedule:load'),
  save: (data) => ipcRenderer.invoke('teamSchedule:save', data)
});

// Server connector for branded builds. Every call resolves to {ok, ...};
// plain Detail registers no handlers for these.
contextBridge.exposeInMainWorld('syncAPI', {
  status: () => ipcRenderer.invoke('sync:status'),
  configure: (cfg) => ipcRenderer.invoke('sync:configure', cfg),
  publish: (snapshot) => ipcRenderer.invoke('sync:publish', snapshot),
  pull: (orgId, cursor) => ipcRenderer.invoke('sync:pull', orgId, cursor),
  decide: (orgId, id, status) => ipcRenderer.invoke('sync:decide', orgId, id, status)
});
