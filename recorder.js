import { soundEngine } from './sound.js';

export class GameRecorder {
  constructor(appContainer) {
    this.appContainer = appContainer;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
    this.recordBtn = null;
    this.statusBadge = null;
  }

  mountUI() {
    // Floating Quick Record Action button on UI
    const container = document.createElement('div');
    container.id = 'demo-recorder-controls';
    container.style.cssText = `
      position: absolute;
      top: 14px;
      right: 14px;
      z-index: 1000;
      display: flex;
      align-items: center;
      gap: 8px;
    `;

    container.innerHTML = `
      <div id="rec-status-badge" style="display: none; background: rgba(239, 68, 68, 0.9); color: white; font-size: 10px; font-weight: bold; padding: 3px 8px; border-radius: 12px; animation: pulse 1s infinite; letter-spacing: 0.5px;">● REC 00:00</div>
      <button id="btn-toggle-record" style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(244, 63, 94, 0.6); color: #f43f5e; padding: 6px 12px; border-radius: 12px; font-size: 11px; font-weight: bold; cursor: pointer; backdrop-filter: blur(8px); display: flex; align-items: center; gap: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
        <span>🎥</span>
        <span id="rec-btn-text">デモ動画録画</span>
      </button>
      <select id="select-rec-angle" style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(147, 197, 253, 0.3); color: #93c5fd; font-size: 10px; padding: 5px 8px; border-radius: 10px; outline: none;">
        <option value="portrait">📱 スマホ縦 (SNS用)</option>
        <option value="cinematic">🎬 シネマティック (ズーム)</option>
        <option value="wide">💻 ワイド俯瞰 (開発記録)</option>
      </select>
    `;

    // The recorder is decorative tooling, so never let it take the game down:
    // #app-container was renamed to #web-game-wrapper in the 3-column rewrite and
    // this line used to throw before the game had even started.
    const host = this.appContainer || document.getElementById('web-game-wrapper') || document.body;
    if (!host) {
      console.warn('Recorder: no mount point found, controls not mounted');
      return;
    }
    host.appendChild(container);

    this.recordBtn = document.getElementById('btn-toggle-record');
    this.statusBadge = document.getElementById('rec-status-badge');
    const angleSelect = document.getElementById('select-rec-angle');

    angleSelect.addEventListener('change', (e) => {
      this.applyCameraAngle(e.target.value);
    });

    this.recordBtn.addEventListener('click', () => {
      if (this.isRecording) {
        this.stopRecording();
      } else {
        this.startRecording(angleSelect.value);
      }
    });
  }

  applyCameraAngle(angle) {
    // #main-content does not exist; the 3-column workspace is the element to frame.
    const main = document.getElementById('web-battle-workspace');
    if (!main) return;
    if (angle === 'cinematic') {
      main.style.transition = 'transform 0.8s cubic-bezier(0.16, 1, 0.3, 1)';
      main.style.transform = 'scale(1.08) translateY(-10px)';
    } else if (angle === 'wide') {
      main.style.transition = 'transform 0.8s cubic-bezier(0.16, 1, 0.3, 1)';
      main.style.transform = 'scale(0.95)';
    } else {
      main.style.transition = 'transform 0.8s cubic-bezier(0.16, 1, 0.3, 1)';
      main.style.transform = 'scale(1)';
    }
  }

  /**
   * Record the actual game.
   *
   * The previous implementation captured #ambient-canvas via captureStream(),
   * i.e. the background starfield only -- the UI, the dial and the boss never
   * appeared. Prefer getDisplayMedia (the player picks this tab), and refuse to
   * pretend otherwise if the browser cannot deliver a usable stream.
   */
  async startRecording(angle = 'portrait') {
    const wantsAudio = true;

    if (!window.MediaRecorder) {
      alert('このブラウザは画面録画に対応していません。');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      alert('このブラウザは画面キャプチャに対応していません。');
      return;
    }

    this.applyCameraAngle(angle);

    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: wantsAudio
      });
    } catch (err) {
      // The user dismissed the picker, or the browser refused. Do not start a
      // fake recording session.
      this.applyCameraAngle('portrait');
      console.warn('Recording cancelled:', err);
      return;
    }

    this.recordedChunks = [];
    let options = { mimeType: 'video/webm;codecs=vp9' };
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options = { mimeType: 'video/webm' };
    }

    this.mediaRecorder = new MediaRecorder(stream, options);
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.recordedChunks.push(e.data);
      }
    };
    this.mediaRecorder.onstop = () => {
      this.saveRecordingBlob();
      // Release the screen-capture indicator as soon as we stop.
      this.stream = null;
    };
    this.mediaRecorder.start(100);
    this.stream = stream;

    // If the player stops sharing from the browser UI, stop cleanly too.
    stream.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => this.stopRecording());
    });

    this.isRecording = true;
    this.statusBadge.style.display = 'block';
    this.recordBtn.querySelector('#rec-btn-text').textContent = '録画停止・保存';
    this.recordBtn.style.background = 'rgba(239, 68, 68, 0.3)';

    let seconds = 0;
    this.timerInterval = setInterval(() => {
      seconds++;
      const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
      const secs = String(seconds % 60).padStart(2, '0');
      this.statusBadge.textContent = `● REC ${mins}:${secs} [${angle}]`;
    }, 1000);
  }

  stopRecording() {
    if (!this.isRecording) return;
    this.isRecording = false;
    clearInterval(this.timerInterval);

    this.statusBadge.style.display = 'none';
    this.recordBtn.querySelector('#rec-btn-text').textContent = 'デモ動画録画';
    this.recordBtn.style.background = 'rgba(15, 23, 42, 0.85)';
    this.applyCameraAngle('portrait');

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }

    // Always release the capture, or the browser keeps showing "sharing".
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  saveRecordingBlob() {
    if (!this.recordedChunks || this.recordedChunks.length === 0) {
      console.warn('Recording produced no data; nothing to save');
      return;
    }
    const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = `ephemere-gameplay-${timestamp}.webm`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
  }
}
