import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('cardforge', {
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke('win:is-maximized'),
  onMaximizeChange: (cb: (maximized: boolean) => void) => {
    const h = (_e: unknown, v: boolean) => cb(v)
    ipcRenderer.on('win:maximized', h)
    return () => ipcRenderer.removeListener('win:maximized', h)
  }
})
