# Demo video tools

`docs/hmv-hostel-hub-walkthrough.webm` (about 5½ minutes) was made with these scripts. They drive the
real app in the installed Microsoft Edge, so there's no browser or ffmpeg download.

1. Start the backend on a freshly seeded database (port 8002) and the frontend on http://localhost:5180.
2. `npm install`
3. `npm run smoke`: opens every page for every role and reports failed API calls or error screens.
4. `npm run video`: records the walkthrough frames (CDP screencast) into `out/frames/`.
5. `node encode.mjs`: turns the frames into `out/hmv-hostel-hub-walkthrough.webm` with the browser's
   MediaRecorder. This runs in real time.

Set `APP_URL`, `API_URL` or `BROWSER_CHANNEL=chrome` to change the defaults.
