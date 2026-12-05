const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  pickImage: () => ipcRenderer.invoke('image:pick'),
  storeImage: (src) => ipcRenderer.invoke('image:store', src),
  pickPath: (kind) => ipcRenderer.invoke('path:pick', kind),
  showPath: (p) => ipcRenderer.invoke('path:show', p),
  pathExists: (p) => ipcRenderer.invoke('path:exists', p),
  openUrl: (url) => ipcRenderer.invoke('url:open', url),
  openDataDir: () => ipcRenderer.invoke('data:openDir'),
  boothSearch: (keywords, opts) => ipcRenderer.invoke('booth:search', keywords, opts),
  boothItem: (urlOrId, opts) => ipcRenderer.invoke('booth:item', urlOrId, opts),
  boothSaveImage: (url) => ipcRenderer.invoke('booth:saveImage', url),
  libDefault: () => ipcRenderer.invoke('lib:default'),
  libIsInside: (root, p) => ipcRenderer.invoke('lib:isInside', root, p),
  libOpen: (root) => ipcRenderer.invoke('lib:open', root),
  libMove: (args) => ipcRenderer.invoke('lib:move', args),
  appVersion: () => ipcRenderer.invoke('app:version'),
  setLang: (lang) => ipcRenderer.invoke('app:setLang', lang),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdate: (cb) => ipcRenderer.on('update:status', (_e, d) => cb(d)),
  konoDetect: () => ipcRenderer.invoke('kono:detect'),
  konoRead: (dir) => ipcRenderer.invoke('kono:read', dir),
  // ドラッグ&ドロップされたファイルの実パス
  filePath: (file) => webUtils.getPathForFile(file),
});
