# Demo video tools

`docs/hmv-hostel-hub-walkthrough.webm` (about 6 minutes, with voiceover) was made with these scripts. They drive the
real app in the installed Microsoft Edge, so there's no browser or ffmpeg download.

1. Start the backend on a freshly seeded database (port 8002) and the frontend on http://localhost:5180.
2. `npm install`
3. `npm run smoke`: opens every page for every role and reports failed API calls or error screens.
4. `npm run video`: records the walkthrough frames (CDP screencast) into `out/frames/` and the voiceover into
   `out/voice/`. The voice is the Microsoft Zira voice that comes with Windows (`tts.ps1`, System.Speech).
5. `node encode.mjs`: mixes the frames and voice clips into `out/hmv-hostel-hub-walkthrough.webm` with the browser's
   MediaRecorder (this runs in real time), then `fix-seek.mjs` adds the duration and a seek index so every
   player can open the file and jump to any point.

Set `APP_URL`, `API_URL`, `BROWSER_CHANNEL=chrome`, `TTS_VOICE` or `TTS_RATE` to change the defaults.
