const { ipcRenderer } = require('electron');

let audioContext;
let analyser;
let microphone;
let isAudioRunning = false;

let lastBeatTime = Date.now();
let lastSilenceSent = false;
let animationId;
let localStream = null;

let isMidiLearning = false;
let isKeyLearning = false;

let selectedVkCode = 65; // Default 'A'
let energyHistory = [];
const historySize = 50; // Larger history for smoother average

let midiAccess = null;

// UI Elements
const audioSourceSelect = document.getElementById('audioSource');
const startAudioBtn = document.getElementById('startAudioBtn');
const stopAudioBtn = document.getElementById('stopAudioBtn');

const outputMode = document.getElementById('outputMode');
const panelMidi = document.getElementById('panelMidi');
const panelKeyboard = document.getElementById('panelKeyboard');
const panelOsc = document.getElementById('panelOsc');
const statusMessage = document.getElementById('statusMessage');

const autoStopCheckbox = document.getElementById('autoStop');

// MIDI Elements
const midiOutputSelect = document.getElementById('midiOutput');
const midiNoteInput = document.getElementById('midiNote');
const midiChannelInput = document.getElementById('midiChannel');

// Key Elements
const keyboardOutputInput = document.getElementById('keyboardOutput');
const learnKeyBtn = document.getElementById('learnKeyBtn');

const btnPrev = document.getElementById('btnPrev');
const btnPlayPause = document.getElementById('btnPlayPause');
const btnNext = document.getElementById('btnNext');

const sensitivityInput = document.getElementById('sensitivity');
const sensitivityVal = document.getElementById('sensitivityVal');
const debounceInput = document.getElementById('debounce');
const beatIndicator = document.getElementById('beatIndicator');
const canvas = document.getElementById('visualizer');
const canvasCtx = canvas.getContext('2d');

const oscPathInput = document.getElementById('oscPath');

sensitivityInput.addEventListener('input', () => {
    let val = parseInt(sensitivityInput.value) / 100.0;
    sensitivityVal.textContent = val.toFixed(1) + "x";
});

outputMode.addEventListener('change', () => {
    panelMidi.style.display = 'none';
    panelKeyboard.style.display = 'none';
    panelOsc.style.display = 'none';
    
    if (outputMode.value === 'midi') panelMidi.style.display = 'block';
    else if (outputMode.value === 'keyboard') panelKeyboard.style.display = 'block';
    else if (outputMode.value === 'osc') panelOsc.style.display = 'block';
});
outputMode.dispatchEvent(new Event('change'));

btnPrev.addEventListener('click', () => ipcRenderer.send('send-vk', 177));
btnPlayPause.addEventListener('click', () => ipcRenderer.send('send-vk', 179));
btnNext.addEventListener('click', () => ipcRenderer.send('send-vk', 176));

// --- MIDI INIT ---
if (navigator.requestMIDIAccess) {
    navigator.requestMIDIAccess().then(access => {
        midiAccess = access;
        updateMidiDevices();
        midiAccess.onstatechange = updateMidiDevices;
    }).catch(() => console.log("MIDI restricted"));
}

function updateMidiDevices() {
    midiOutputSelect.innerHTML = '';
    const outputs = Array.from(midiAccess.outputs.values());
    if (outputs.length === 0) midiOutputSelect.add(new Option("No hardware outputs", ""));
    outputs.forEach(o => midiOutputSelect.add(new Option(o.name, o.id)));
}

// --- LEARN KEYBOARD ---
learnKeyBtn.addEventListener('click', () => {
    if (isKeyLearning) return;
    isKeyLearning = true;
    learnKeyBtn.textContent = "Wait...";
    const keyListener = (e) => {
        e.preventDefault();
        keyboardOutputInput.value = e.key === " " ? "Space" : e.key;
        selectedVkCode = e.keyCode;
        isKeyLearning = false;
        learnKeyBtn.textContent = "Success!";
        document.removeEventListener('keydown', keyListener);
        setTimeout(() => { learnKeyBtn.textContent = "Learn Key"; }, 1500);
    };
    document.addEventListener('keydown', keyListener);
});

// --- OUTPUT EXECUTION ---
function sendMidiNote(note, channel, vel = 127) {
    if (!midiAccess) return;
    const outputId = midiOutputSelect.value;
    const output = midiAccess.outputs.get(outputId);
    if (!output) return;
    output.send([0x90 + (channel - 1), note, vel]);
    setTimeout(() => output.send([0x80 + (channel - 1), note, 0]), 80);
}

function triggerStopSignal() {
    statusMessage.textContent = "SILENCE DETECTED - STOP SENT";
    statusMessage.style.color = "#d9534f";
    
    if (outputMode.value === 'osc') {
        ipcRenderer.send('send-osc', { path: '/stop', port: 7700 });
    } else if (outputMode.value === 'keyboard') {
        ipcRenderer.send('send-vk', 27); // ESC Key (Global Stop in QLC)
    }
    
    setTimeout(() => {
        statusMessage.textContent = "Listening...";
        statusMessage.style.color = "";
    }, 2000);
}

function triggerBeat() {
    const now = Date.now();
    const debounce = parseInt(debounceInput.value) || 150;
    if (now - lastBeatTime > debounce) {
        lastBeatTime = now;
        lastSilenceSent = false;
        beatIndicator.classList.add('active');
        setTimeout(() => beatIndicator.classList.remove('active'), 80);
        
        statusMessage.textContent = "BEAT DETECTED";
        
        if (outputMode.value === 'midi') {
            sendMidiNote(parseInt(midiNoteInput.value), parseInt(midiChannelInput.value));
        } else if (outputMode.value === 'keyboard') {
            ipcRenderer.send('send-vk', selectedVkCode);
        } else if (outputMode.value === 'osc') {
            ipcRenderer.send('send-osc', { path: oscPathInput.value, port: 7700 });
        }
    }
}

// --- AUDIO LOGIC ---
function processAudio() {
    if (!isAudioRunning) return;
    
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);

    let currentEnergy = 0;
    const binCount = 6; 
    for (let i = 0; i < binCount; i++) currentEnergy += dataArray[i];
    currentEnergy = currentEnergy / binCount;
    
    energyHistory.push(currentEnergy);
    if(energyHistory.length > historySize) energyHistory.shift();
    
    // Sort energy to get a more stable "noise floor" average by ignoring peaks
    let sorted = [...energyHistory].sort((a,b) => a-b);
    let noiseFloor = sorted[Math.floor(sorted.length * 0.5)]; // Median
    
    let multiplier = (parseInt(sensitivityInput.value) / 100.0);
    let thresholdValue = noiseFloor * multiplier;
    
    // Beat Detection with minimum noise gate (20)
    if (currentEnergy > thresholdValue && currentEnergy > 20) {
        triggerBeat();
    }

    // Silence detection (1.5s timeout)
    if (autoStopCheckbox.checked && !lastSilenceSent && (Date.now() - lastBeatTime > 1500)) {
        triggerStopSignal();
        lastSilenceSent = true;
    }

    // Dynamic Visualization
    const width = canvas.width;
    const height = canvas.height;
    canvasCtx.clearRect(0, 0, width, height);
    
    const barWidth = width / binCount;
    for(let i=0; i<binCount; i++) {
        let barHeight = (dataArray[i] / 255) * height;
        canvasCtx.fillStyle = dataArray[i] > thresholdValue ? '#00cc66' : '#999999';
        canvasCtx.fillRect(i * barWidth, height - barHeight, barWidth - 2, barHeight);
    }
    
    // Threshold Line
    const threshY = height - ((thresholdValue / 255) * height);
    canvasCtx.beginPath();
    canvasCtx.moveTo(0, threshY); canvasCtx.lineTo(width, threshY);
    canvasCtx.strokeStyle = '#ff4444'; canvasCtx.lineWidth = 2; canvasCtx.stroke();

    animationId = requestAnimationFrame(processAudio);
}

startAudioBtn.addEventListener('click', async () => {
    try {
        const source = audioSourceSelect.value;
        let stream;
        if (source === 'microphone') {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
            const sources = await ipcRenderer.invoke('get-desktop-sources');
            stream = await navigator.mediaDevices.getUserMedia({
                audio: { mandatory: { chromeMediaSource: 'desktop' } },
                video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sources[0].id } }
            });
        }
        localStream = stream;
        audioContext = new AudioContext();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 512; 
        audioContext.createMediaStreamSource(stream).connect(analyser);
        isAudioRunning = true;
        startAudioBtn.disabled = true; stopAudioBtn.disabled = false;
        statusMessage.textContent = "Listening...";
        
        canvas.width = canvas.parentElement.clientWidth; canvas.height = 100;
        energyHistory = [];
        lastBeatTime = Date.now();
        lastSilenceSent = false;
        processAudio();
    } catch (err) { 
        alert("Error: " + err.message); 
        statusMessage.textContent = "Standby";
    }
});

stopAudioBtn.addEventListener('click', () => {
    isAudioRunning = false;
    cancelAnimationFrame(animationId);
    if (audioContext) audioContext.close();
    if (localStream) localStream.getTracks().forEach(t => t.stop());
    startAudioBtn.disabled = false; stopAudioBtn.disabled = true;
    statusMessage.textContent = "Stopped";
});
