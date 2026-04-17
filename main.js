const { app, BrowserWindow, systemPreferences, ipcMain, desktopCapturer } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const osc = require('osc');

const udpPort = new osc.UDPPort({
    localAddress: "0.0.0.0",
    localPort: 0,
    remoteAddress: "127.0.0.1",
    remotePort: 7700
});
udpPort.open();


let ps;

function setupNativeSender() {
  if (ps) return;
  ps = spawn(path.join(__dirname, 'sender.exe'));
}

ipcMain.handle('get-desktop-sources', async () => {
  const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
  return sources.map(s => ({id: s.id, name: s.name}));
});

ipcMain.on('send-vk', (event, vkCode) => {
  if (!ps) setupNativeSender();
  
  if (ps && ps.stdin.writable && vkCode) {
      try {
        ps.stdin.write(`${vkCode}\n`);
      } catch(e) {}
  }
});

ipcMain.on('send-osc', (event, { path, port }) => {
    udpPort.send({
        address: path,
        args: [
            { type: "f", value: 1.0 }
        ]
    }, "127.0.0.1", port);
    
    setTimeout(() => {
        udpPort.send({
            address: path,
            args: [
                { type: "f", value: 0.0 }
            ]
        }, "127.0.0.1", port);
    }, 100);
});

function createWindow () {
  const win = new BrowserWindow({
    width: 600,
    height: 700,
    title: "SPLUS BeatTrigger",
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    autoHideMenuBar: true
  });

  win.webContents.session.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    return true;
  });

  win.webContents.session.setDevicePermissionHandler((details) => {
    return true;
  });

  win.loadFile('index.html');
  setupNativeSender();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  if (ps) ps.kill();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
