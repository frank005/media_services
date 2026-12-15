# Agora Media Services Demo

A comprehensive demo application showcasing four Agora media services:
- **Media Pull**: Pull video streams from external URLs into Agora channels
- **Media Push**: Push Agora channel streams to external platforms (Facebook, YouTube, Custom RTMP)
- **Media Gateway**: Bridge OBS Studio with Agora channels via WebSocket
- **Cloud Transcoding**: Real-time transcoding, audio mixing, and video compositing

## Features

### Media Pull
- Start Media Pull with custom video URL (default AWS URL provided)
- List all active Media Pulls
- Delete Media Pulls
- Join channel as audience member to view the pulled stream
- RESTful API integration for all operations

### Media Push
- Join as host using Agora SDK or use Media Pull as source
- Push streams to Facebook, YouTube, or custom RTMP endpoints
- Get converter status
- Update push configuration
- Delete converters
- Join channel as audience member

### Media Gateway
- Connect to OBS Studio via WebSocket
- Start/Stop Media Gateway streams
- Get gateway status
- Complete OBS setup instructions included
- Join channel as audience member to view gateway streams

### Cloud Transcoding
- Acquire builder token and create/update/destroy transcoding tasks
- Query task status by Task ID
- Create and query ABR transcoding templates
- Mix multiple RTC/CDN inputs; publish to RTC channel(s) or CDN URL(s) per task

## Project Structure

```
media_services/
├── frontend/              # Frontend application files
│   ├── index.html        # Main HTML file
│   ├── css/              # Stylesheets
│   │   └── modern-ui-library.css
│   └── js/               # JavaScript files
│       ├── app.js        # Main application logic
│       ├── AccessToken2.js
│       ├── RtcTokenBuilder2.js
│       └── pako.min.js
├── netlify/              # Netlify Functions (backend proxy)
│   └── functions/
│       └── proxy.js      # Generic API proxy function
├── netlify.toml          # Netlify configuration
├── server.js             # Optional local dev server (npm start)
└── package.json          # Node.js dependencies
```

## Deployment

### Deploy to Netlify

This application uses Netlify Functions to proxy API requests, avoiding CORS preflight issues. To deploy:

1. **Connect to Netlify**:
   - Push this repository to GitHub
   - Connect your GitHub repository to Netlify
   - Netlify will automatically detect the `netlify.toml` configuration

2. **Build Settings** (auto-detected):
   - Build command: (none required)
   - Publish directory: `frontend`
   - Functions directory: `netlify/functions`

3. **Deploy**:
   - Netlify will automatically deploy on every push to the main branch
   - Or trigger a manual deploy from the Netlify dashboard

### Local Development

Either use the Netlify CLI:

```bash
npm install -g netlify-cli
netlify dev          # http://localhost:8888
```

or the bundled Express server, which serves `frontend/` and runs the same proxy function at the same path (Node 18+):

```bash
npm install
npm start            # http://localhost:8000 (override with PORT=...)
```

## Setup

1. **Clone or download this repository**

2. **Open `frontend/index.html` in a web browser** (or deploy to Netlify)

3. **Set API Credentials**:
   - Click "Set API Credentials" button
   - Enter your Agora:
     - Customer ID
     - Customer Secret
     - App ID
   - Credentials are saved in browser localStorage

4. **For Media Gateway (OBS Setup)**:
   - Install OBS Studio
   - Open OBS → Tools → WebSocket Server Settings
   - Enable WebSocket Server
   - Set Server Port to 4455
   - Enable Authentication
   - Set a custom Server Password (remember this!)
   - Enter the password in the demo interface
   - Click "Connect to OBS"

## Usage

### Media Pull
1. Enter a video URL (default AWS URL is pre-filled)
2. Enter channel name (default: "testChannel")
3. Optionally set UID and Token
4. Click "Start Media Pull"
5. Click "Join as Audience" to view the stream in the video player
6. Use "List Media Pulls" to see all active pulls
7. Use "Delete Media Pull" to stop a pull

### Media Push
1. Choose join method (SDK Host or Media Pull)
2. Enter channel name
3. Select destination (Facebook, YouTube, or Custom)
4. Enter RTMP URL and Stream Key for selected destination
5. Click "Start Push"
6. Converter ID will be auto-populated for status/update/delete operations
7. Click "Join as Audience" to view the stream

### Media Gateway
1. Set up OBS WebSocket (see Setup section)
2. Enter OBS WebSocket password and port
3. Click "Connect to OBS"
4. Enter channel name
5. Click "Start Gateway"
6. Start streaming from OBS
7. Click "Join as Audience" to view the stream

### Cloud Transcoding
1. Configure audio/video inputs, canvas, watermarks, and outputs in the Cloud Transcoding tab
2. Click **Acquire Builder Token** (token is valid up to 5 minutes; create the task within **2 seconds** for best results)
3. Click **Create Task** (requires the builder token from step 2)
4. One task should use **either** RTC outputs **or** CDN outputs per Agora docs; use two tasks for RTC + CDN. Multi-resolution tiers may use ABR templates (`channel_codecId`).
5. Use **Query Task** with a Task ID (query-by-ID only; no list-all API)
6. Use **Update Task** (Task ID, builder token, `sequenceId` starting at 0)
7. Use **Destroy Task** to stop a task
8. Use **Create/Update Template** and **Query Templates** for ABR templates
9. **RTC input tokens vs host tokens** (see info box in the Cloud Transcoding tab):
   - **Host Join** (top of page): your camera/mic UID (e.g. `1001`) and a token generated for that UID.
   - **Input `rtcUid`**: which publisher to pull — usually the same as your host UID (`1001`).
   - **Input `rtcToken`**: generate with uid **`0`** (Agora assigns the transcoder a random join UID; uid `0` is “any UID” for that token). Do not paste your host token here.
   - **Output `rtcToken`**: generate for the output row’s **`rtcUid`** — the UID the transcoder uses when publishing the mixed stream.

## API Endpoints Used

Paths below are relative to `https://api.agora.io` unless noted. `{region}` is `na`, `eu`, `ap` or `cn`. Reference: https://docs.agora.io/en/api-reference/api-ref/

### Media Pull
- `POST /{region}/v1/projects/{appid}/cloud-player/players` - Create cloud player
- `GET /v1/projects/{appid}/cloud-player/players` - List cloud players (follows `nextPageToken`)
- `PATCH /{region}/v1/projects/{appid}/cloud-player/players/{playerId}?sequence=` - Update (stream URL, volume, pause, seek)
- `DELETE /{region}/v1/projects/{appid}/cloud-player/players/{playerId}` - Delete cloud player

Update and delete go to the region the player was created in. The app remembers that region, and a per-player `sequence`, in `localStorage`.

### Media Push
- `POST /{region}/v1/projects/{appid}/rtmp-converters[?regionHintIp=]` - Create converter
- `GET /v1/projects/{appid}/rtmp-converters` and `GET /v1/projects/{appid}/channels/{channel}/rtmp-converters` - List (follows `cursor`)
- `GET /{region}/v1/projects/{appid}/rtmp-converters/{converterId}` - Query converter
- `PATCH /{region}/v1/projects/{appid}/rtmp-converters/{converterId}?sequence=` - Update converter (with vertical layout, only `rtmpUrl`)
- `DELETE /{region}/v1/projects/{appid}/rtmp-converters/{converterId}` - Delete converter

### Media Gateway
- `POST /{region}/v1/projects/{appid}/rtls/ingress/streamkeys` - Create streaming key
- `GET` / `DELETE /{region}/v1/projects/{appid}/rtls/ingress/streamkeys/{streamKey}` - Query / delete streaming key
- `PUT` / `PATCH` / `DELETE /{region}/v1/projects/{appid}/rtls/ingress/stream-templates/{templateId}` - Create-reset / update / delete flow configuration template
- `PUT /{region}/v1/projects/{appid}/rtls/ingress/appconfig` - Set global template (`settings.defaultStreamTemplate`)
- `GET /{region}/v1/projects/{appid}/rtls/ingress/online-streams[?channel=]` - List online streams
- `GET` / `DELETE /{region}/v1/projects/{appid}/rtls/ingress/online-streams/{sid}` - Query / force-disconnect a stream
- `POST https://api.sd-rtn.com/{region}/v1/projects/{appid}/rtls/ingress/online-streams/{sid}/mute` - Mute or unmute (`settings.audioMuted` / `settings.videoMuted`)

### Cloud Transcoding (on `https://api.sd-rtn.com`)
- `POST /v1/projects/{appid}/rtsc/cloud-transcoder/builderTokens` - Acquire builder token
- `POST /v1/projects/{appid}/rtsc/cloud-transcoder/tasks?builderToken=` - Create transcoding task
- `GET /v1/projects/{appid}/rtsc/cloud-transcoder/tasks/{taskId}?builderToken=` - Query task by ID
- `PATCH /v1/projects/{appid}/rtsc/cloud-transcoder/tasks/{taskId}?builderToken=&sequenceId=&updateMask=services.cloudTranscoder.config` - Update task. `sequenceId` starts at 1 and must increase; Query syncs it from the server.
- `DELETE /v1/projects/{appid}/rtsc/cloud-transcoder/tasks/{taskId}?builderToken=` - Destroy task. A 206 response means it is still processing.
- `POST /v1/projects/{appid}/rtls/abr/config/codecs/{codecId}` - Create or update ABR transcoding template (not in Agora's public docs)
- `GET /v1/projects/{appid}/rtls/abr/config/codecs` - Query ABR transcoding templates (not in Agora's public docs)

## Video Player

Media Pull, Media Push, and Media Gateway tabs include a player to join the channel as audience. The Cloud Transcoding tab does not include a player — subscribe to the **output** RTC channel (or CDN playback URL) separately.

## Browser Compatibility

- Chrome (recommended)
- Firefox
- Safari
- Edge

## Dependencies

- Agora RTC SDK (loaded via CDN)
- Tailwind CSS (loaded via CDN)
- Modern UI Library (included)

## Notes

- All API credentials are stored in browser localStorage
- Video players are per-service (separate for each tab)
- OBS WebSocket connection is required for Media Gateway
- Media Gateway returns a streaming key that should be used in OBS with server: `rtmp://rtmp.agora.io/live`
- Some operations require IDs from previous operations (Player ID, Converter ID, Task ID, Stream Key)
- **API requests are proxied through Netlify Functions** to avoid CORS preflight issues
- The proxy function handles all Agora API calls (api.agora.io and api.sd-rtn.com)

## Documentation Links

- [Media Pull Documentation](https://docs.agora.io/en/media-pull/overview/product-overview)
- [Media Push Documentation](https://docs.agora.io/en/media-push/overview/product-overview)
- [Media Gateway Documentation](https://docs.agora.io/en/media-gateway/overview/product-overview)
- [Cloud Transcoding Documentation](https://docs.agora.io/en/cloud-transcoding/overview/product-overview)
- [Agora REST API Examples (Postman)](https://documenter.getpostman.com/view/6319646/SVSLr9AM#6aed9690-285e-45f0-a329-c995adbd0956)

## License

This demo is provided as-is for demonstration purposes.

