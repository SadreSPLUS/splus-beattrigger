# SPLUS BeatTrigger (v0.1-beta) 🎚️⚡

**SPLUS BeatTrigger** is a professional, high-performance Sound-to-Light control tool designed for stage lighting software like **QLC+**. It analyzes real-time audio (Desktop or Microphone) and triggers lighting cues via native OSC, MIDI, or Keyboard simulation.

---

## 🌟 Key Features
- **Adaptive Beat Detection**: Uses a median-based noise floor algorithm for rock-solid sync.
- **Driverless QLC+ Integration**: Built-in native **OSC (Open Sound Control)** support. No virtual MIDI cables required.
- **Hardware Key Simulation**: Includes a native C# driver wrapper to trigger PC keyboard shortcuts globally with zero latency.
- **Media Controls**: Integrated buttons for system-wide Play/Pause/Skip for your soundtracks.
- **Auto-Stop Intelligence**: Automatically triggers a stop signal (/stop or ESC) after 1.5s of silence to darken lights during breaks.
- **Real-time Visualizer**: Watch the frequency bands and trigger threshold in action.

## 🚀 How to Use
1. **Source**: Select your Audio Source (e.g., Desktop Audio).
2. **Mode**: Choose your Output Mode (**OSC** is recommended for QLC+).
3. **Trigger**: Tune the Sensitivity slider (Multiplier). The red line represents the dynamic trigger level.
4. **Sync**: In QLC+, enable OSC Input on `127.0.0.1` (Port 7700) and use "Auto Detect" to map the `/beat` signal.

## 🛠️ Requirements & Development
- **OS**: Windows 10/11
- **Platform**: Built with [Electron](https://www.electronjs.org/) and Node.js.
- **Native Helper**: Utilizes a C# `sender.exe` for low-level system keyboard events.

### Installation (for Developers)
```bash
# Clone the repository
git clone https://github.com/SadreSPLUS/splus-beattrigger.git

# Install dependencies
npm install

# Run the app
npm start

# Build executable
npm run package
```

---
*Created by SPLUS - Professional Light & Sound Integration.*  
<sub><sup>*Built with AI assistance*</sup></sub>
