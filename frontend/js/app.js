// Global variables
let customerId = localStorage.getItem("customerId") || "";
let customerSecret = localStorage.getItem("customerSecret") || "";
let appid = localStorage.getItem("appid") || "";
let appCertificate = localStorage.getItem("appCertificate") || "";
let region = localStorage.getItem("region") || "na"; // Default to North America (na/eu/ap/cn)

// Function to refresh credentials from localStorage
function refreshCredentials() {
    customerId = localStorage.getItem("customerId") || "";
    customerSecret = localStorage.getItem("customerSecret") || "";
    appid = localStorage.getItem("appid") || "";
    appCertificate = localStorage.getItem("appCertificate") || "";
    region = localStorage.getItem("region") || "na";
    console.log("Credentials refreshed from localStorage");
}

// Separate RTC clients for host and audience
let hostRtcClient = null;
let audienceRtcClient = null;
let localAudioTrack = null;
let localVideoTrack = null;

// Media Push converter ID
let mediaPushConverterId = null;

// Media Pull player ID
let mediaPullPlayerId = null;

// Media Gateway streaming key
let mediaGatewayStreamKey = null;

// Cloud Transcoding task ID and instance ID
let transcodingTaskId = null;
let transcodingInstanceId = null;

// OBS WebSocket connection
let obsWebSocket = null;

// Popup notification system
var popups = 0;
function showPopup(message) {
    const newPopup = popups + 1;
    const y = document.createElement('div');
    y.id = `popup-${newPopup}`;
    y.className = "popupHidden";
    y.textContent = message;
    document.getElementById("popup-section").appendChild(y);
    const x = document.getElementById(`popup-${newPopup}`);
    x.className = "popupShow";
    const z = popups * 10;
    x.style.left = `${50 + z}%`;
    popups++;
    setTimeout(function() {
        const popup = document.getElementById(`popup-${newPopup}`);
        if (popup) {
            popup.remove();
            popups--;
        }
    }, 3000);
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const tabId = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(tabId).classList.add('active');
    });
});

// Tooltip positioning - ensure tooltips appear above elements and aren't clipped
let tooltipEl = null;
let tooltipTimeout = null;
let currentTooltipElement = null;
const tooltipElements = new WeakSet(); // Track which elements have tooltip listeners

function setupTooltips() {
    // Create a single tooltip element that we'll reuse
    if (!tooltipEl) {
        tooltipEl = document.createElement('div');
        tooltipEl.id = 'global-tooltip';
        document.body.appendChild(tooltipEl);
    }
    
    // Add tooltips to elements that don't have them yet
    document.querySelectorAll('[data-tooltip], [title]').forEach(element => {
        // Skip if we've already added listeners to this element
        if (tooltipElements.has(element)) return;
        
        // Get tooltip text (prefer data-tooltip over title)
        const tooltipText = element.getAttribute('data-tooltip') || element.getAttribute('title');
        if (!tooltipText) return;
        
        // Store original title if it exists, then remove it to prevent native browser tooltip
        const originalTitle = element.getAttribute('title');
        if (originalTitle) {
            element.setAttribute('data-original-title', originalTitle);
            element.removeAttribute('title');
        }
        
        // Also remove title if data-tooltip exists (prevent double tooltips)
        if (element.getAttribute('data-tooltip') && element.hasAttribute('title')) {
            element.removeAttribute('title');
        }
        
        // Mark this element as having tooltip listeners
        tooltipElements.add(element);
        
        element.addEventListener('mouseenter', function(e) {
            // Clear any existing timeout
            if (tooltipTimeout) {
                clearTimeout(tooltipTimeout);
            }
            
            currentTooltipElement = this;
            
            // Small delay to prevent tooltip flicker
            tooltipTimeout = setTimeout(() => {
                if (currentTooltipElement !== this) return;
                
                // Get element position relative to viewport FIRST
                const rect = this.getBoundingClientRect();
                
                // Set tooltip text and make it visible (but off-screen) to measure
                tooltipEl.textContent = tooltipText;
                tooltipEl.style.position = 'fixed';
                tooltipEl.style.visibility = 'hidden';
                tooltipEl.style.display = 'block';
                tooltipEl.style.left = '-9999px';
                tooltipEl.style.top = '-9999px';
                
                // Force a reflow to get accurate dimensions
                void tooltipEl.offsetHeight;
                
                // Calculate tooltip dimensions
                const tooltipWidth = tooltipEl.offsetWidth;
                const tooltipHeight = tooltipEl.offsetHeight;
                
                // Position above the element, centered horizontally
                // getBoundingClientRect() gives viewport coordinates, which work with position: fixed
                let left = rect.left + (rect.width / 2);
                let top = rect.top - tooltipHeight - 10;
                
                // Adjust if tooltip goes off screen horizontally
                if (left - tooltipWidth / 2 < 10) {
                    left = tooltipWidth / 2 + 10;
                } else if (left + tooltipWidth / 2 > window.innerWidth - 10) {
                    left = window.innerWidth - tooltipWidth / 2 - 10;
                }
                
                // Adjust if tooltip goes off screen vertically (show below instead)
                if (top < 10) {
                    top = rect.bottom + 10;
                }
                
                // Set final position and make visible
                tooltipEl.style.left = left + 'px';
                tooltipEl.style.top = top + 'px';
                tooltipEl.style.transform = 'translateX(-50%)';
                tooltipEl.style.visibility = 'visible';
                tooltipEl.style.zIndex = '10001';
            }, 300); // Small delay to prevent flicker
        });
        
        element.addEventListener('mouseleave', function() {
            if (tooltipTimeout) {
                clearTimeout(tooltipTimeout);
                tooltipTimeout = null;
            }
            currentTooltipElement = null;
            tooltipEl.style.display = 'none';
        });
    });
}

// Initialize tooltips when DOM is ready
function initTooltips() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', setupTooltips);
    } else {
        setupTooltips();
    }
}

initTooltips();

// Re-setup tooltips when new elements are added (for dynamic content)
const observer = new MutationObserver(function(mutations) {
    let shouldResetup = false;
    mutations.forEach(function(mutation) {
        mutation.addedNodes.forEach(function(node) {
            if (node.nodeType === 1 && (node.hasAttribute('data-tooltip') || node.hasAttribute('title') || node.querySelector('[data-tooltip], [title]'))) {
                shouldResetup = true;
            }
        });
    });
    if (shouldResetup) {
        setTimeout(setupTooltips, 100);
    }
});

observer.observe(document.body, {
    childList: true,
    subtree: true
});

// Auth popup
function toggleAuthPopup() {
    const popup = document.getElementById("authPopup");
    if (customerId) {
        document.getElementById("customerId").value = customerId;
    }
    if (customerSecret) {
        document.getElementById("customerSecret").value = customerSecret;
    }
    if (appid) {
        document.getElementById("appid").value = appid;
    }
    if (appCertificate) {
        document.getElementById("appCertificate").value = appCertificate;
    }
    if (region) {
        document.getElementById("region").value = region;
    }
    popup.classList.toggle("hidden");
    
    // Save on close
    if (!popup.classList.contains("hidden")) {
        const saveBtn = popup.querySelector('button');
        saveBtn.onclick = () => {
            customerId = document.getElementById("customerId").value.trim();
            customerSecret = document.getElementById("customerSecret").value.trim();
            appid = document.getElementById("appid").value.trim();
            appCertificate = document.getElementById("appCertificate").value.trim();
            region = document.getElementById("region").value.trim();
            localStorage.setItem("customerId", customerId);
            localStorage.setItem("customerSecret", customerSecret);
            localStorage.setItem("appid", appid);
            localStorage.setItem("appCertificate", appCertificate);
            localStorage.setItem("region", region);
            console.log("Credentials saved:", { customerId: customerId.substring(0, 10) + "...", appid, region });
            toggleAuthPopup();
            showPopup("Credentials saved!");
        };
    }
}

// Validate API credentials - read directly from localStorage
function validateCredentials() {
    const cid = localStorage.getItem("customerId") || "";
    const csecret = localStorage.getItem("customerSecret") || "";
    const aid = localStorage.getItem("appid") || "";
    
    if (!cid || cid.trim() === "") {
        throw new Error("Customer ID is required. Please set API credentials first.");
    }
    if (!csecret || csecret.trim() === "") {
        throw new Error("Customer Secret is required. Please set API credentials first.");
    }
    if (!aid || aid.trim() === "") {
        throw new Error("App ID is required. Please set API credentials first.");
    }
}

// Get auth headers - Basic Auth with base64 encoded customerId:customerSecret
// Read directly from localStorage like cloud-record-console reads from DOM, ensuring we always have latest values
function getAuthHeaders() {
    // Always read fresh from localStorage to ensure we have the latest values
    const cid = localStorage.getItem("customerId") || "";
    const csecret = localStorage.getItem("customerSecret") || "";
    
    if (!cid || !csecret) {
        throw new Error("Customer ID and Customer Secret are required. Please set API credentials first.");
    }
    
    const authString = `${cid}:${csecret}`;
    const encoded = btoa(authString);
    const header = `Basic ${encoded}`;
    console.log("Auth header generated (first 20 chars):", header.substring(0, 20) + "...");
    return header;
}

// ============================================
// SHARED HELPERS
// ============================================

// Escape a value before inserting it into innerHTML
function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Remember which region a resource (player / converter) was created in.
// Agora requires update/delete to use the same region as create.
function rememberResourceRegion(kind, id, region) {
    if (id) localStorage.setItem(`${kind}_region_${id}`, region);
}
function getResourceRegion(kind, id) {
    return localStorage.getItem(`${kind}_region_${id}`) || localStorage.getItem("region") || "na";
}
function forgetResource(kind, id) {
    localStorage.removeItem(`${kind}_region_${id}`);
    localStorage.removeItem(`${kind}_seq_${id}`);
}

// Per-resource, persisted, strictly increasing update sequence.
// Survives page reloads so updates aren't silently ignored by Agora.
function peekSequence(kind, id) {
    const stored = parseInt(localStorage.getItem(`${kind}_seq_${id}`), 10);
    return isNaN(stored) ? 0 : stored;
}
function commitSequence(kind, id, usedValue) {
    localStorage.setItem(`${kind}_seq_${id}`, String(usedValue + 1));
}

// Read a response body as JSON if possible, otherwise text. Empty body -> null.
async function readResponseBody(response) {
    const text = await response.text();
    if (!text || !text.trim()) return null;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

// Throw a descriptive error for a non-2XX response
async function ensureOk(response) {
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
    }
}

// Join an RTMP server URL and stream key without producing a double slash
function joinRtmpUrl(server, key) {
    const s = (server || "").trim().replace(/\/+$/, "");
    const k = (key || "").trim().replace(/^\/+/, "");
    return `${s}/${k}`;
}

// Proxy function to route API calls through Netlify Functions
async function proxyFetch(url, options = {}) {
    try {
        // Parse the URL to extract base domain and path
        const urlObj = new URL(url);
        const base = urlObj.hostname; // e.g., api.agora.io or api.sd-rtn.com
        const path = urlObj.pathname; // e.g., /na/v1/projects/...
        const search = urlObj.search; // query string
        
        // Build proxy URL: /.netlify/functions/proxy/{base}{path}{search}
        const proxyUrl = `/.netlify/functions/proxy/${base}${path}${search}`;
        
        // Prepare headers for proxy
        const proxyHeaders = {
            'Content-Type': 'application/json',
        };
        
        // Forward Authorization header if present
        if (options.headers && options.headers.Authorization) {
            proxyHeaders['Authorization'] = options.headers.Authorization;
        }
        
        // Prepare fetch options
        const proxyOptions = {
            method: options.method || 'GET',
            headers: proxyHeaders,
        };
        
        // Add body for non-GET requests
        if (options.body) {
            proxyOptions.body = options.body;
        }
        
        console.log("Proxying request:", proxyUrl);
        console.log("Method:", proxyOptions.method);
        console.log("Headers:", proxyOptions.headers);
        
        // Make the proxied request
        const response = await fetch(proxyUrl, proxyOptions);
        
        console.log("Proxy response status:", response.status);
        
        // Return response in the same format as direct fetch
        return response;
    } catch (error) {
        console.error("Proxy error:", error);
        throw error;
    }
}

// Media Push destination change handler
document.getElementById("mps-destination").addEventListener("change", (e) => {
    const dest = e.target.value;
    document.getElementById("mps-custom-config").classList.toggle("hidden", dest !== "custom");
    document.getElementById("mps-facebook-config").classList.toggle("hidden", dest !== "facebook");
    document.getElementById("mps-youtube-config").classList.toggle("hidden", dest !== "youtube");
});

// Media Push mode change handler (transcoded vs non-transcoded)
document.getElementById("mps-mode").addEventListener("change", (e) => {
    const mode = e.target.value;
    const transcodedOptions = document.getElementById("mps-transcoded-options");
    transcodedOptions.classList.toggle("hidden", mode !== "transcoded");
});

// Media Push layout type change handler
document.getElementById("mps-layout-type").addEventListener("change", (e) => {
    const layoutType = e.target.value;
    const verticalOptions = document.getElementById("mps-vertical-layout-options");
    verticalOptions.classList.toggle("hidden", layoutType !== "1");
});

// ============================================
// MEDIA PULL
// ============================================

// Build the Media Pull create body from the form (shared by Start and Copy JSON)
function buildMediaPullStartBody() {
    const url = document.getElementById("mp-url").value.trim();
    const channel = document.getElementById("mp-channel").value.trim();
    const uidRaw = document.getElementById("mp-uid").value.trim();
    const token = document.getElementById("mp-token").value.trim();
    const repeatTime = document.getElementById("mp-repeat-time").value;

    const player = {
        streamUrl: url,
        channelName: channel,
        name: `Player_${Date.now()}`
    };

    // uid: 0 lets Agora assign a UID; a non-numeric value is sent as a string user account
    if (uidRaw === "") {
        player.uid = 0;
    } else if (/^\d+$/.test(uidRaw)) {
        player.uid = parseInt(uidRaw, 10);
    } else {
        player.account = uidRaw;
    }

    if (token) player.token = token;

    // repeatTime: optional, default 1; -1 = loop forever; 0 is not allowed
    if (repeatTime !== "") {
        const repeatTimeInt = parseInt(repeatTime, 10);
        if (!isNaN(repeatTimeInt) && repeatTimeInt !== 0) {
            player.repeatTime = repeatTimeInt;
        }
    }

    return { player };
}

// Build the Media Pull update body. Only fields the user actually changed are sent:
// streamUrl only if it differs from the URL the player is currently playing.
function buildMediaPullUpdateBody(playerId) {
    const url = document.getElementById("mp-url").value.trim();
    const volume = document.getElementById("mp-volume").value;
    const seekPosition = document.getElementById("mp-seek").value;
    const isPause = document.getElementById("mp-pause").checked;

    const player = {};
    const currentUrl = playerId ? localStorage.getItem(`mediapull_url_${playerId}`) : null;
    if (url && url !== currentUrl) {
        player.streamUrl = url;
    }

    if (volume !== "" && volume !== null) {
        const volumeInt = parseInt(volume, 10);
        if (!isNaN(volumeInt) && volumeInt >= 0 && volumeInt <= 200) {
            player.audioOptions = { volume: volumeInt };
        }
    }

    // The checkbox reflects the desired playback state
    player.isPause = isPause;

    if (seekPosition !== "" && seekPosition !== null) {
        const seekInt = parseInt(seekPosition, 10);
        if (!isNaN(seekInt) && seekInt >= 0) {
            player.seekPosition = seekInt;
        }
    }

    return { player };
}

async function startMediaPull() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const body = buildMediaPullStartBody();
    if (!body.player.streamUrl || !body.player.channelName) {
        showPopup("URL and Channel Name are required");
        return;
    }

    const responseEl = document.getElementById("mp-response");
    responseEl.textContent = "Starting Media Pull...";

    try {
        const region = localStorage.getItem("region") || "na";
        const appid = localStorage.getItem("appid") || "";
        const url = `https://api.agora.io/${region}/v1/projects/${appid}/cloud-player/players`;

        const response = await proxyFetch(url, {
            method: "POST",
            headers: {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body),
        });

        await ensureOk(response);
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);
        if (result.player && result.player.id) {
            const id = result.player.id;
            mediaPullPlayerId = id;
            document.getElementById("mp-player-id").value = id;
            forgetResource("mediapull", id);
            rememberResourceRegion("mediapull", id, region);
            localStorage.setItem(`mediapull_url_${id}`, body.player.streamUrl);
            showPopup("Media Pull started successfully!");
        } else {
            showPopup(`Error: ${result.message || "Failed to start Media Pull"}`);
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function listMediaPulls() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const responseEl = document.getElementById("mp-response");
    responseEl.textContent = "Listing Media Pulls...";

    try {
        const appid = localStorage.getItem("appid") || "";
        const players = [];
        const pages = [];
        let pageToken = "";
        // Follow nextPageToken (bounded to avoid runaway loops)
        for (let page = 0; page < 20; page++) {
            const qs = pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : "";
            const response = await proxyFetch(`https://api.agora.io/v1/projects/${appid}/cloud-player/players${qs}`, {
                method: "GET",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                    "Authorization": getAuthHeaders()
                },
            });
            await ensureOk(response);
            const result = await response.json();
            pages.push(result);
            if (Array.isArray(result.players)) players.push(...result.players);
            pageToken = result.nextPageToken;
            if (!pageToken) break;
        }

        responseEl.textContent = JSON.stringify(pages.length === 1 ? pages[0] : pages, null, 2);

        const listEl = document.getElementById("mp-list");
        if (players.length > 0) {
            listEl.innerHTML = players.map(player => `
                <div class="modern-panel p-2 mb-2">
                    <div class="flex justify-between items-center">
                        <div>
                            <p class="font-semibold">Name: ${escapeHtml(player.name || 'N/A')}</p>
                            <p class="text-sm text-gray-400">Channel: ${escapeHtml(player.channelName || 'N/A')}</p>
                            <p class="text-sm text-gray-400">Status: ${escapeHtml(player.status || 'N/A')}</p>
                            <p class="text-sm text-gray-400">ID: ${escapeHtml(player.id)}</p>
                        </div>
                        <button onclick="deleteMediaPullById('${escapeHtml(player.id)}')" class="modern-btn-remove">Delete</button>
                    </div>
                </div>
            `).join("");
        } else {
            listEl.innerHTML = '<p class="text-sm text-gray-400">No active Media Pulls</p>';
        }

        showPopup(`Found ${players.length} Media Pull(s)`);
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function updateMediaPull() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const idInput = document.getElementById("mp-player-id").value.trim();
    if (!idInput) {
        showPopup("Please enter a Player ID in the ID Management section");
        return;
    }

    const responseEl = document.getElementById("mp-response");
    responseEl.textContent = "Updating Media Pull...";

    // Only streamUrl, audioOptions.volume, isPause and seekPosition are updatable
    const body = buildMediaPullUpdateBody(idInput);

    try {
        // Update must go to the region the player was created in
        const region = getResourceRegion("mediapull", idInput);
        const appid = localStorage.getItem("appid") || "";
        const sequence = peekSequence("mediapull", idInput);
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/cloud-player/players/${encodeURIComponent(idInput)}?sequence=${sequence}`, {
            method: "PATCH",
            headers: {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body),
        });

        await ensureOk(response);
        commitSequence("mediapull", idInput, sequence);
        if (body.player.streamUrl) {
            localStorage.setItem(`mediapull_url_${idInput}`, body.player.streamUrl);
        }

        // Response body is empty on success (status 2XX)
        const result = await readResponseBody(response);
        responseEl.textContent = result === null
            ? `Update successful (sequence ${sequence}, empty response body)`
            : (typeof result === "string" ? result : JSON.stringify(result, null, 2));

        showPopup("Media Pull updated successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function deleteMediaPull() {
    const idInput = document.getElementById("mp-player-id").value.trim();
    if (idInput) {
        await deleteMediaPullById(idInput);
    } else {
        const id = prompt("Enter Media Pull ID to delete:");
        if (!id) return;
        await deleteMediaPullById(id.trim());
    }
}

async function deleteMediaPullById(id) {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const responseEl = document.getElementById("mp-response");
    responseEl.textContent = "Deleting Media Pull...";

    try {
        // Delete must go to the region the player was created in
        const region = getResourceRegion("mediapull", id);
        const appid = localStorage.getItem("appid") || "";
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/cloud-player/players/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);

        // Success: 200 OK with empty body or 204 No Content
        const result = await readResponseBody(response);
        responseEl.textContent = result === null
            ? `Media Pull deleted successfully (${response.status})`
            : (typeof result === "string" ? result : JSON.stringify(result, null, 2));

        forgetResource("mediapull", id);
        localStorage.removeItem(`mediapull_url_${id}`);
        if (id === mediaPullPlayerId || id === document.getElementById("mp-player-id").value.trim()) {
            mediaPullPlayerId = null;
            document.getElementById("mp-player-id").value = "";
        }

        showPopup("Media Pull deleted successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

// ============================================
// MEDIA PUSH
// ============================================

// Build the destination RTMP URL from the selected destination's server + key.
// Returns "" when either part is missing.
function buildMediaPushRtmpUrl() {
    const destination = document.getElementById("mps-destination").value;
    const ids = {
        facebook: ["mps-fb-url", "mps-fb-key"],
        youtube: ["mps-yt-url", "mps-yt-key"],
        custom: ["mps-custom-url", "mps-custom-key"]
    }[destination];
    if (!ids) return "";
    const server = document.getElementById(ids[0]).value.trim();
    const key = document.getElementById(ids[1]).value.trim();
    if (!server || !key) return "";
    return joinRtmpUrl(server, key);
}

function parseIntOrNull(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const n = parseInt(value, 10);
    return isNaN(n) ? null : n;
}

function parseCanvasColor(value) {
    if (!value) return null;
    const hex = value.trim().replace(/^#/, "").replace(/^0x/i, "");
    const n = parseInt(hex, 16);
    return isNaN(n) ? null : n;
}

// Validate transcoding values against the documented Media Push ranges
function validateMediaPushValues(v) {
    const errors = [];
    const inRange = (val, min, max, label) => {
        if (val !== null && (val < min || val > max)) errors.push(`${label} must be ${min}-${max}`);
    };
    inRange(v.canvasWidth, 66, 1920, "Canvas width");
    inRange(v.canvasHeight, 66, 1920, "Canvas height");
    inRange(v.videoBitrate, 1, 10000, "Video bitrate");
    inRange(v.videoFramerate, 1, 30, "Video frame rate");
    inRange(v.audioBitrate, 32, 128, "Audio bitrate");
    if (v.audioSampleRate !== null && ![32000, 44100, 48000].includes(v.audioSampleRate)) {
        errors.push("Audio sample rate must be 32000, 44100 or 48000");
    }
    if (v.audioChannels !== null && ![1, 2].includes(v.audioChannels)) {
        errors.push("Audio channels must be 1 or 2");
    }
    return errors;
}

function readMediaPushVideoForm() {
    return {
        canvasWidth: parseIntOrNull(document.getElementById("mps-canvas-width").value),
        canvasHeight: parseIntOrNull(document.getElementById("mps-canvas-height").value),
        canvasColor: parseCanvasColor(document.getElementById("mps-canvas-color").value),
        videoBitrate: parseIntOrNull(document.getElementById("mps-video-bitrate").value),
        videoFramerate: parseIntOrNull(document.getElementById("mps-video-framerate").value),
        videoGop: parseIntOrNull(document.getElementById("mps-video-gop").value),
        placeholderImage: document.getElementById("mps-placeholder-image").value.trim(),
        layoutType: parseInt(document.getElementById("mps-layout-type").value, 10) || 0,
        maxResolutionUid: parseIntOrNull(document.getElementById("mps-vertical-max-uid").value),
        fillMode: document.getElementById("mps-vertical-fill-mode").value
    };
}

// Build the Media Push create request. Returns { body, regionHintIp, errors }.
function buildMediaPushStartBody() {
    const errors = [];
    const mode = document.getElementById("mps-mode").value;
    const channel = document.getElementById("mps-channel").value.trim();
    const name = document.getElementById("mps-name").value.trim();
    const uidRaw = document.getElementById("mps-uid").value.trim() || "444";
    const regionHintIp = document.getElementById("mps-region-hint-ip").value.trim();
    const idleTimeout = parseIntOrNull(document.getElementById("mps-idle-timeout").value);
    const jitterBufferSizeMs = parseIntOrNull(document.getElementById("mps-jitter-buffer").value);

    if (!channel) errors.push("Channel Name is required");
    const uid = parseIntOrNull(uidRaw);
    if (uid === null || !/^\d+$/.test(uidRaw)) errors.push("UID must be a number");

    const rtmpUrl = buildMediaPushRtmpUrl();
    if (!rtmpUrl) errors.push("RTMP URL and Stream Key are required for the selected destination");

    const converter = {
        name: name || `Converter_${Date.now()}`,
        rtmpUrl: rtmpUrl
    };
    if (idleTimeout !== null) converter.idleTimeout = idleTimeout;
    if (jitterBufferSizeMs !== null) {
        if (jitterBufferSizeMs >= 0 && jitterBufferSizeMs <= 1000) {
            converter.jitterBufferSizeMs = jitterBufferSizeMs;
        } else {
            errors.push("Jitter buffer must be 0-1000 ms");
        }
    }

    if (mode === "raw") {
        // Non-transcoded: push the stream of an existing publisher as-is
        converter.rawOptions = {
            rtcChannel: channel,
            rtcStreamUid: uid ?? 0
        };
    } else {
        const v = readMediaPushVideoForm();
        const audio = {
            codecProfile: document.getElementById("mps-audio-codec-profile").value,
            sampleRate: parseIntOrNull(document.getElementById("mps-audio-sample-rate").value) ?? 48000,
            bitrate: parseIntOrNull(document.getElementById("mps-audio-bitrate").value) ?? 48,
            audioChannels: parseIntOrNull(document.getElementById("mps-audio-channels").value) ?? 1
        };
        const canvasWidth = v.canvasWidth ?? 640;
        const canvasHeight = v.canvasHeight ?? 360;
        errors.push(...validateMediaPushValues({
            ...v, canvasWidth, canvasHeight,
            audioBitrate: audio.bitrate, audioSampleRate: audio.sampleRate, audioChannels: audio.audioChannels
        }));

        const videoOptions = {
            canvas: { width: canvasWidth, height: canvasHeight },
            bitrate: v.videoBitrate ?? 800,
            frameRate: v.videoFramerate ?? 15,
            codec: document.getElementById("mps-video-codec").value,
            codecProfile: document.getElementById("mps-video-codec-profile").value
        };
        if (v.canvasColor !== null) videoOptions.canvas.color = v.canvasColor;
        if (v.videoGop !== null) videoOptions.gop = v.videoGop;
        if (v.placeholderImage) videoOptions.defaultPlaceholderImageUrl = v.placeholderImage;

        if (v.layoutType === 1) {
            // Vertical layout: `vertical` is required when layoutType is 1.
            // maxResolutionUid is optional (loudest speaker otherwise; layout refreshes every 3s).
            videoOptions.layoutType = 1;
            videoOptions.vertical = { fillMode: v.fillMode };
            if (v.maxResolutionUid !== null) videoOptions.vertical.maxResolutionUid = v.maxResolutionUid;
        } else {
            // Custom layout: `layout` is required when layoutType is 0
            videoOptions.layout = [{
                rtcStreamUid: uid ?? 0,
                region: { xPos: 0, yPos: 0, zIndex: 1, width: canvasWidth, height: canvasHeight }
            }];
        }

        const audioStreamUids = document.getElementById("mps-audio-stream-uids").value;
        if (audioStreamUids.trim()) {
            audio.rtcStreamUids = audioStreamUids.split(",").map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
        }

        converter.transcodeOptions = {
            rtcChannel: channel,
            audioOptions: audio,
            videoOptions: videoOptions
        };
    }

    return { body: { converter }, regionHintIp, errors };
}

// Build the Media Push update request. Returns { body, errors }.
// Per docs: name, idleTimeout, rtcChannel, audioOptions, codec and codecProfile can't be updated,
// and with vertical layout (layoutType 1) only rtmpUrl can be updated.
function buildMediaPushUpdateBody() {
    const errors = [];
    const converter = {};
    const fields = [];

    const rtmpUrl = buildMediaPushRtmpUrl();
    if (rtmpUrl) {
        converter.rtmpUrl = rtmpUrl;
        fields.push("rtmpUrl");
    }

    const mode = document.getElementById("mps-mode").value;
    const v = readMediaPushVideoForm();
    if (mode === "transcoded" && v.layoutType !== 1) {
        errors.push(...validateMediaPushValues({ ...v, audioBitrate: null, audioSampleRate: null, audioChannels: null }));
        const videoOptions = {};

        if (v.canvasWidth !== null || v.canvasHeight !== null || v.canvasColor !== null) {
            videoOptions.canvas = {};
            if (v.canvasWidth !== null) videoOptions.canvas.width = v.canvasWidth;
            if (v.canvasHeight !== null) videoOptions.canvas.height = v.canvasHeight;
            if (v.canvasColor !== null) videoOptions.canvas.color = v.canvasColor;
            fields.push("transcodeOptions.videoOptions.canvas");

            // Keep the layout region in step with the canvas size
            const uid = parseIntOrNull(document.getElementById("mps-uid").value) ?? 444;
            if (v.canvasWidth !== null && v.canvasHeight !== null) {
                videoOptions.layout = [{
                    rtcStreamUid: uid,
                    region: { xPos: 0, yPos: 0, zIndex: 1, width: v.canvasWidth, height: v.canvasHeight }
                }];
                fields.push("transcodeOptions.videoOptions.layout");
            }
        }
        if (v.videoBitrate !== null) {
            videoOptions.bitrate = v.videoBitrate;
            fields.push("transcodeOptions.videoOptions.bitrate");
        }
        if (v.videoFramerate !== null) {
            videoOptions.frameRate = v.videoFramerate;
            fields.push("transcodeOptions.videoOptions.frameRate");
        }
        if (v.videoGop !== null) {
            videoOptions.gop = v.videoGop;
            fields.push("transcodeOptions.videoOptions.gop");
        }
        if (v.placeholderImage) {
            videoOptions.defaultPlaceholderImageUrl = v.placeholderImage;
            fields.push("transcodeOptions.videoOptions.defaultPlaceholderImageUrl");
        }
        if (Object.keys(videoOptions).length > 0) {
            converter.transcodeOptions = { videoOptions };
        }
    } else if (mode === "transcoded" && v.layoutType === 1 && !rtmpUrl) {
        errors.push("With vertical layout only the RTMP URL can be updated: enter a destination URL and stream key");
    }

    if (fields.length === 0 && errors.length === 0) {
        errors.push("Nothing to update: enter a new RTMP URL/stream key or change transcoding options");
    }

    return { body: { converter, fields: fields.join(",") }, errors };
}

async function startMediaPush() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    refreshCredentials();
    const { body, regionHintIp, errors } = buildMediaPushStartBody();
    if (errors.length) {
        showPopup(errors.join("; "));
        return;
    }

    const responseEl = document.getElementById("mps-response");
    responseEl.textContent = "Starting Media Push...";

    try {
        let url = `https://api.agora.io/${region}/v1/projects/${appid}/rtmp-converters`;
        if (regionHintIp) {
            url += `?regionHintIp=${encodeURIComponent(regionHintIp)}`;
        }

        const response = await proxyFetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body)
        });

        await ensureOk(response);
        const pushResult = await response.json();
        responseEl.textContent = JSON.stringify(pushResult, null, 2);

        if (pushResult.converter && pushResult.converter.id) {
            const id = pushResult.converter.id;
            mediaPushConverterId = id;
            forgetResource("mediapush", id);
            rememberResourceRegion("mediapush", id, region);
            document.getElementById("mps-converter-id").value = id;
            document.getElementById("mps-converter-info").innerHTML = `
                <div class="modern-panel p-2">
                    <p class="font-semibold">Converter ID: ${escapeHtml(id)}</p>
                    <p class="text-sm text-gray-400">Status: ${escapeHtml(pushResult.converter.state || "connecting")}</p>
                    <p class="text-sm text-gray-400">Name: ${escapeHtml(pushResult.converter.name || body.converter.name || "N/A")}</p>
                </div>
            `;
            showPopup("Media Push started successfully!");
        } else {
            showPopup(`Error: ${pushResult.message || "Failed to start Media Push"}`);
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function listMediaPush() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    refreshCredentials();
    const responseEl = document.getElementById("mps-response");
    const queryChannel = document.getElementById("mps-query-channel").value.trim();

    // List has no region prefix
    const baseUrl = queryChannel
        ? `https://api.agora.io/v1/projects/${appid}/channels/${encodeURIComponent(queryChannel)}/rtmp-converters`
        : `https://api.agora.io/v1/projects/${appid}/rtmp-converters`;

    responseEl.textContent = "Listing Media Push converters...";

    try {
        const members = [];
        const pages = [];
        let totalCount = null;
        let cursor = null;
        // Follow the cursor until it is 0 (bounded to avoid runaway loops)
        for (let page = 0; page < 20; page++) {
            const url = cursor ? `${baseUrl}?cursor=${encodeURIComponent(cursor)}` : baseUrl;
            const response = await proxyFetch(url, {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": getAuthHeaders()
                },
            });
            await ensureOk(response);
            const result = await response.json();
            pages.push(result);
            const data = result.data || {};
            if (Array.isArray(data.members)) members.push(...data.members);
            if (data.total_count !== undefined) totalCount = data.total_count;
            cursor = data.cursor;
            if (!cursor || String(cursor) === "0") break;
        }

        responseEl.textContent = JSON.stringify(pages.length === 1 ? pages[0] : pages, null, 2);

        const infoEl = document.getElementById("mps-converter-info");
        if (members.length > 0) {
            infoEl.innerHTML = `
                <div class="space-y-2">
                    <p class="text-sm font-semibold">Found ${members.length} converter(s)${totalCount !== null ? ` (Total: ${escapeHtml(totalCount)})` : ""}</p>
                    ${members.map(converter => {
                        const id = converter.converterId || converter.id;
                        return `
                        <div class="modern-panel p-2">
                            <p class="font-semibold">Converter ID: ${escapeHtml(id)}</p>
                            <p class="text-sm text-gray-400">Status: ${escapeHtml(converter.state || "Unknown")}</p>
                            <p class="text-sm text-gray-400">Channel: ${escapeHtml(converter.rtcChannel || "N/A")}</p>
                            <p class="text-sm text-gray-400">Name: ${escapeHtml(converter.converterName || "N/A")}</p>
                            <p class="text-sm text-gray-400">RTMP URL: ${escapeHtml(converter.rtmpUrl || "N/A")}</p>
                            <button onclick="document.getElementById('mps-converter-id').value='${escapeHtml(id)}'; showPopup('Converter ID set!')" class="modern-btn modern-btn-secondary mt-2 text-xs">Use This ID</button>
                        </div>`;
                    }).join("")}
                </div>
            `;
            showPopup(`Found ${members.length} converter(s)`);
        } else {
            infoEl.innerHTML = '<p class="text-sm text-gray-400">No converters found</p>';
            showPopup("No converters found");
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function getMediaPushStatus() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    refreshCredentials();
    const idInput = document.getElementById("mps-converter-id").value.trim();
    if (!idInput) {
        showPopup("Please enter a Converter ID");
        return;
    }

    const responseEl = document.getElementById("mps-response");
    responseEl.textContent = "Getting Converter status...";

    try {
        const resourceRegion = getResourceRegion("mediapush", idInput);
        const response = await proxyFetch(`https://api.agora.io/${resourceRegion}/v1/projects/${appid}/rtmp-converters/${encodeURIComponent(idInput)}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);

        // Transcoded responses are flat; raw responses are wrapped in `converter`
        const c = result.converter || result;
        const infoEl = document.getElementById("mps-converter-info");
        infoEl.innerHTML = `
            <div class="modern-panel p-2">
                <p class="font-semibold">Converter ID: ${escapeHtml(c.id || idInput)}</p>
                <p class="text-sm text-gray-400">Status: ${escapeHtml(c.state || "Unknown")}</p>
                <p class="text-sm text-gray-400">Name: ${escapeHtml(c.name || "N/A")}</p>
                <p class="text-sm text-gray-400">Channel: ${escapeHtml(c.transcodeOptions?.rtcChannel || c.rawOptions?.rtcChannel || "N/A")}</p>
                <p class="text-sm text-gray-400">RTMP URL: ${escapeHtml(c.rtmpUrl || "N/A")}</p>
                ${c.createTs ? `<p class="text-sm text-gray-400">Created: ${new Date(c.createTs * 1000).toLocaleString()}</p>` : ""}
                ${c.updateTs ? `<p class="text-sm text-gray-400">Updated: ${new Date(c.updateTs * 1000).toLocaleString()}</p>` : ""}
            </div>
        `;

        showPopup("Converter status retrieved successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function updateMediaPush() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    refreshCredentials();
    const idInput = document.getElementById("mps-converter-id").value.trim();
    if (idInput) {
        mediaPushConverterId = idInput;
    }
    if (!mediaPushConverterId) {
        showPopup("No Converter ID available. Start a Media Push first or enter an ID.");
        return;
    }

    const { body, errors } = buildMediaPushUpdateBody();
    if (errors.length) {
        showPopup(errors.join("; "));
        return;
    }

    const responseEl = document.getElementById("mps-response");
    responseEl.textContent = "Updating Media Push...";

    try {
        const resourceRegion = getResourceRegion("mediapush", mediaPushConverterId);
        const sequence = peekSequence("mediapush", mediaPushConverterId);
        const response = await proxyFetch(`https://api.agora.io/${resourceRegion}/v1/projects/${appid}/rtmp-converters/${encodeURIComponent(mediaPushConverterId)}?sequence=${sequence}`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body)
        });
        await ensureOk(response);
        commitSequence("mediapush", mediaPushConverterId, sequence);

        const result = await readResponseBody(response);
        responseEl.textContent = result === null
            ? `Update successful (sequence ${sequence})`
            : (typeof result === "string" ? result : JSON.stringify(result, null, 2));
        showPopup("Media Push updated successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function deleteMediaPush() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    refreshCredentials();
    const idInput = document.getElementById("mps-converter-id").value.trim();
    let converterId = idInput || mediaPushConverterId;
    if (!converterId) {
        converterId = (prompt("Enter Converter ID:") || "").trim();
        if (!converterId) return;
    }

    const responseEl = document.getElementById("mps-response");
    responseEl.textContent = "Deleting Media Push...";

    try {
        const resourceRegion = getResourceRegion("mediapush", converterId);
        const response = await proxyFetch(`https://api.agora.io/${resourceRegion}/v1/projects/${appid}/rtmp-converters/${encodeURIComponent(converterId)}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);

        // Success: 200 OK with empty body or 204 No Content
        const result = await readResponseBody(response);
        responseEl.textContent = result === null
            ? `Media Push deleted successfully (${response.status})`
            : (typeof result === "string" ? result : JSON.stringify(result, null, 2));

        forgetResource("mediapush", converterId);
        mediaPushConverterId = null;
        document.getElementById("mps-converter-id").value = "";
        document.getElementById("mps-converter-info").innerHTML = '<p class="text-sm text-gray-400">Converter ID will appear here after creation</p>';
        showPopup("Media Push deleted successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

// ============================================
// MEDIA GATEWAY
// ============================================

// Store pending OBS WebSocket requests
const obsPendingRequests = new Map();

// Helper function to compute OBS WebSocket v5 authentication
async function computeOBSAuth(password, salt, challenge) {
    // Step 1: secret = Base64( SHA256(password + salt) )
    const passwordSalt = password + salt;
    const passwordSaltBytes = new TextEncoder().encode(passwordSalt);
    const passwordSaltHash = await crypto.subtle.digest('SHA-256', passwordSaltBytes);
    const secret = btoa(String.fromCharCode(...new Uint8Array(passwordSaltHash)));
    
    // Step 2: auth = Base64( SHA256(secret + challenge) )
    const secretChallenge = secret + challenge;
    const secretChallengeBytes = new TextEncoder().encode(secretChallenge);
    const secretChallengeHash = await crypto.subtle.digest('SHA-256', secretChallengeBytes);
    const auth = btoa(String.fromCharCode(...new Uint8Array(secretChallengeHash)));
    
    return auth;
}

async function connectOBS() {
    // Close any existing connection first
    if (obsWebSocket && obsWebSocket.readyState === WebSocket.OPEN) {
        console.log("Closing existing OBS connection...");
        obsWebSocket.close(1000, "Reconnecting");
        obsWebSocket = null;
        // Wait a bit for the connection to close
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    // Get password from panel first, then fall back to Media Gateway section, then localStorage
    const panelPasswordEl = document.getElementById("obs-panel-password");
    const mgPasswordEl = document.getElementById("mg-obs-password");
    const password = panelPasswordEl?.value || mgPasswordEl?.value || localStorage.getItem("obsWebSocketPassword") || "";
    
    // Get host and port from advanced settings or use defaults
    const host = document.getElementById("mg-obs-host")?.value || "127.0.0.1";
    const port = document.getElementById("mg-obs-port")?.value || 4455;
    
    if (!password) {
        showPopup("OBS WebSocket Password is required");
        return;
    }
    
    // Save password to localStorage for future use
    localStorage.setItem("obsWebSocketPassword", password);
    
    // Sync password to panel if it exists
    const panelPassword = document.getElementById("obs-panel-password");
    if (panelPassword) {
        panelPassword.value = password;
    }
    
    const statusEl = document.getElementById("mg-obs-status");
    const connectionStatusEl = document.getElementById("mg-obs-connection-status");
    statusEl.textContent = "Connecting to OBS...";
    if (connectionStatusEl) connectionStatusEl.textContent = "";
    
    // Update panel status
    const panelStatus = document.getElementById("obs-panel-status");
    if (panelStatus) {
        panelStatus.innerHTML = '<span class="text-blue-400">Connecting...</span>';
    }
    
    try {
        // Using OBS WebSocket 5.x protocol
        const ws = new WebSocket(`ws://${host}:${port}`);
        
        ws.onopen = () => {
            statusEl.textContent = "WebSocket opened, waiting for Hello...";
        };
        
        ws.onmessage = async (event) => {
            try {
                const data = JSON.parse(event.data);
                
                if (data.op === 0) {
                    // Hello message - contains authentication challenge
                    statusEl.textContent = "Received Hello, authenticating...";
                    
                    const helloData = data.d;
                    const rpcVersion = helloData.rpcVersion || 1;
                    
                    // Check if authentication is required
                    if (helloData.authentication) {
                        const challenge = helloData.authentication.challenge;
                        const salt = helloData.authentication.salt;
                        
                        // Compute authentication hash
                        const auth = await computeOBSAuth(password, salt, challenge);
                        
                        // Send Identify message with authentication
                        ws.send(JSON.stringify({
                            op: 1,
                            d: {
                                rpcVersion: rpcVersion,
                                authentication: auth
                            }
                        }));
                    } else {
                        // No authentication required
                        ws.send(JSON.stringify({
                            op: 1,
                            d: {
                                rpcVersion: rpcVersion
                            }
                        }));
                    }
                } else if (data.op === 2) {
                    // Identified - authentication successful
                    // Set the WebSocket reference immediately so disconnect works
                    obsWebSocket = ws;
                    // Only update the main status element to avoid duplicate messages
                    statusEl.innerHTML = '<span class="text-green-400">✓ Identified to OBS</span>';
                    // Clear connection status or leave it empty until ConnectionOpened
                    if (connectionStatusEl) {
                        connectionStatusEl.textContent = "";
                    }
                    
                    // Update panel status
                    const panelStatus = document.getElementById("obs-panel-status");
                    if (panelStatus) {
                        panelStatus.innerHTML = '<span class="text-green-400">✓ Identified</span>';
                    }
                    
                    // Show sections immediately after identification (don't wait for ConnectionOpened)
                    console.log("OBS Identified - showing profile and streaming sections");
                    const profileSection = document.getElementById("mg-obs-profile-section");
                    if (profileSection) {
                        console.log("Found profile section, removing hidden class");
                        profileSection.classList.remove("hidden");
                        // Load profiles
                        try {
                            await listOBSProfiles();
                        } catch (e) {
                            console.error("Error loading profiles:", e);
                        }
                    } else {
                        console.error("Profile section not found!");
                    }
                    
                    const streamingSection = document.getElementById("mg-obs-streaming-section");
                    if (streamingSection) {
                        console.log("Found streaming section, removing hidden class");
                        streamingSection.classList.remove("hidden");
                    } else {
                        console.error("Streaming section not found!");
                    }
                    
                        // Sync panel UI
                        syncOBSPanelUI();
                        
                        // Start preview updates
                        startOBSPreview();
                        // If PIP is visible, start PIP preview too
                        if (isPIPVisible) {
                            startOBSPreviewPIP();
                        }
                } else if (data.op === 5) {
                    // Event message
                    if (data.d && data.d.eventType === "ConnectionOpened") {
                        // Ensure WebSocket reference is set (should already be set from op: 2)
                        obsWebSocket = ws;
                        statusEl.innerHTML = '<span class="text-green-400">✓ Connected to OBS</span>';
                        if (connectionStatusEl) {
                            connectionStatusEl.innerHTML = '<span class="text-green-400">✓ Connected to OBS</span>';
                        }
                        showPopup("Connected to OBS successfully!");
                        
                        // Ensure sections are visible (they should already be from op: 2, but double-check)
                        const profileSection = document.getElementById("mg-obs-profile-section");
                        if (profileSection && profileSection.classList.contains("hidden")) {
                            profileSection.classList.remove("hidden");
                        }
                        
                        const streamingSection = document.getElementById("mg-obs-streaming-section");
                        if (streamingSection && streamingSection.classList.contains("hidden")) {
                            streamingSection.classList.remove("hidden");
                        }
                    } else if (data.d && data.d.eventType === "StreamStateChanged") {
                        // Handle stream state changes
                        const outputState = data.d.eventData?.outputState;
                        const statusEl = document.getElementById("mg-obs-streaming-status");
                        
                        if (outputState === "OBS_WEBSOCKET_OUTPUT_STARTED") {
                            const statusHTML = '<span class="text-green-400 text-sm">✓ Streaming Started</span>';
                            if (statusEl) {
                                statusEl.innerHTML = '<span class="text-green-400">✓ Streaming Started</span>';
                            }
                            updateOBSPanelStreamingStatus(statusHTML);
                            showPopup("OBS streaming started!");
                        } else if (outputState === "OBS_WEBSOCKET_OUTPUT_STOPPED") {
                            const statusHTML = '<span class="text-yellow-400 text-sm">Streaming Stopped</span>';
                            if (statusEl) {
                                statusEl.innerHTML = '<span class="text-yellow-400">Streaming Stopped</span>';
                            }
                            updateOBSPanelStreamingStatus(statusHTML);
                            showPopup("OBS streaming stopped");
                        } else if (outputState === "OBS_WEBSOCKET_OUTPUT_STARTING") {
                            const statusHTML = '<span class="text-blue-400 text-sm">Starting stream...</span>';
                            if (statusEl) {
                                statusEl.innerHTML = '<span class="text-blue-400">Starting stream...</span>';
                            }
                            updateOBSPanelStreamingStatus(statusHTML);
                        } else if (outputState === "OBS_WEBSOCKET_OUTPUT_STOPPING") {
                            const statusHTML = '<span class="text-yellow-400 text-sm">Stopping stream...</span>';
                            if (statusEl) {
                                statusEl.innerHTML = '<span class="text-yellow-400">Stopping stream...</span>';
                            }
                            updateOBSPanelStreamingStatus(statusHTML);
                        }
                    } else if (data.d && data.d.eventType === "ConnectionClosed") {
                        statusEl.innerHTML = '<span class="text-red-400">✗ Connection closed by OBS</span>';
                        if (connectionStatusEl) {
                            connectionStatusEl.innerHTML = '<span class="text-red-400">✗ Connection closed by OBS</span>';
                        }
                        obsWebSocket = null;
                        stopOBSPreview();
                        const profileSection = document.getElementById("mg-obs-profile-section");
                        if (profileSection) profileSection.classList.add("hidden");
                        const streamingSection = document.getElementById("mg-obs-streaming-section");
                        if (streamingSection) streamingSection.classList.add("hidden");
                    }
                } else if (data.op === 7) {
                    // RequestResponse - handle responses to our requests
                    if (data.d && data.d.requestId) {
                        const requestId = data.d.requestId;
                        const pendingRequest = obsPendingRequests.get(requestId);
                        
                        if (pendingRequest) {
                            clearTimeout(pendingRequest.timeout);
                            obsPendingRequests.delete(requestId);
                            
                            if (data.d.requestStatus && data.d.requestStatus.code === 100) {
                                console.log(`OBS request succeeded: ${pendingRequest.requestType}`, data.d.responseData);
                                pendingRequest.resolve(data.d.responseData);
                            } else {
                                const errorMsg = data.d.requestStatus?.comment || `OBS request failed: ${pendingRequest.requestType}`;
                                console.error(`OBS request failed: ${pendingRequest.requestType}`, data.d.requestStatus);
                                pendingRequest.reject(new Error(errorMsg));
                            }
                        } else {
                            console.log("OBS Request Response (no pending request):", data.d);
                        }
                    }
                }
            } catch (error) {
                console.error("Error processing OBS message:", error);
                statusEl.innerHTML = '<span class="text-red-400">✗ Error processing message</span>';
            }
        };
        
        ws.onerror = (error) => {
            statusEl.innerHTML = '<span class="text-red-400">✗ Connection failed</span>';
            if (connectionStatusEl) connectionStatusEl.innerHTML = '<span class="text-red-400">✗ Connection failed</span>';
            showPopup("Failed to connect to OBS. Make sure OBS is running and WebSocket server is enabled.");
            console.error("OBS WebSocket error:", error);
        };
        
        ws.onclose = (event) => {
            // Reject all pending requests
            obsPendingRequests.forEach((request, requestId) => {
                clearTimeout(request.timeout);
                request.reject(new Error("OBS WebSocket closed"));
            });
            obsPendingRequests.clear();
            
            obsWebSocket = null;
            stopOBSPreview();
            const profileSection = document.getElementById("mg-obs-profile-section");
            if (profileSection) profileSection.classList.add("hidden");
            const streamingSection = document.getElementById("mg-obs-streaming-section");
            if (streamingSection) streamingSection.classList.add("hidden");
            
            if (event.code !== 1000) {
                statusEl.innerHTML = `<span class="text-red-400">✗ Disconnected (code: ${event.code})</span>`;
                if (connectionStatusEl) connectionStatusEl.innerHTML = `<span class="text-red-400">✗ Disconnected (code: ${event.code})</span>`;
            } else {
                statusEl.innerHTML = '<span class="text-gray-400">Disconnected</span>';
                if (connectionStatusEl) connectionStatusEl.innerHTML = '<span class="text-gray-400">Disconnected</span>';
            }
        };
    } catch (error) {
        statusEl.innerHTML = '<span class="text-red-400">✗ Error: ' + error.message + '</span>';
        if (connectionStatusEl) connectionStatusEl.innerHTML = '<span class="text-red-400">✗ Error: ' + error.message + '</span>';
        showPopup(`Error: ${error.message}`);
        console.error("OBS connection error:", error);
    }
}

function disconnectOBS() {
    let wasConnected = false;
    
    // Check if we have a WebSocket reference and it's in a valid state
    if (obsWebSocket && (obsWebSocket.readyState === WebSocket.OPEN || obsWebSocket.readyState === WebSocket.CONNECTING)) {
        wasConnected = true;
        try {
            // Close with normal closure code
            obsWebSocket.close(1000, "User disconnected");
        } catch (error) {
            console.error("Error closing OBS connection:", error);
        }
    }
    
    // Always clear the UI state, regardless of connection state
    obsWebSocket = null;
    stopOBSPreview();
    document.getElementById("mg-obs-status").innerHTML = '<span class="text-gray-400">Disconnected</span>';
    const connectionStatusEl = document.getElementById("mg-obs-connection-status");
    if (connectionStatusEl) connectionStatusEl.innerHTML = '<span class="text-gray-400">Disconnected</span>';
    
    // Update panel status
    const panelStatus = document.getElementById("obs-panel-status");
    if (panelStatus) {
        panelStatus.innerHTML = '<span class="text-gray-400">Disconnected</span>';
    }
    
    // Clear preview
    const previewEl = document.getElementById("obs-preview");
    if (previewEl) {
        previewEl.innerHTML = '<div class="text-gray-400 text-sm">OBS Preview</div>';
    }
    const previewStatusEl = document.getElementById("obs-preview-status");
    if (previewStatusEl) {
        previewStatusEl.textContent = "";
    }
    
    const profileSection = document.getElementById("mg-obs-profile-section");
    if (profileSection) profileSection.classList.add("hidden");
    
    const streamingSection = document.getElementById("mg-obs-streaming-section");
    if (streamingSection) streamingSection.classList.add("hidden");
    
    // Only show one disconnect message
    if (wasConnected) {
        showPopup("Disconnected from OBS");
    }
}

function toggleOBSAdvancedSettings() {
    const settingsEl = document.getElementById("mg-obs-advanced-settings");
    if (settingsEl) settingsEl.classList.toggle("hidden");
}

// Toggle OBS Control Panel visibility
function toggleOBSControlPanel() {
    const panel = document.getElementById("obs-control-panel");
    const toggleBtn = document.getElementById("obs-panel-toggle-btn");
    
    if (panel) {
        const isHidden = panel.classList.contains("hidden");
        panel.classList.toggle("hidden");
        
        // Toggle button is now icon-only, no text change needed
        
        // If showing and OBS is connected, sync the UI
        if (isHidden && obsWebSocket && obsWebSocket.readyState === WebSocket.OPEN) {
            syncOBSPanelUI();
        }
    }
}

// Connect OBS from the control panel
async function connectOBSFromPanel() {
    const panelPassword = document.getElementById("obs-panel-password");
    const mgPassword = document.getElementById("mg-obs-password");
    
    // Sync password between panel and Media Gateway section (if it exists)
    if (panelPassword && mgPassword) {
        mgPassword.value = panelPassword.value;
    }
    
    // Ensure password is set
    if (!panelPassword?.value) {
        showPopup("Please enter OBS WebSocket password");
        panelPassword?.focus();
        return;
    }
    
    // Use the existing connectOBS function
    await connectOBS();
    
    // Update panel status
    const panelStatus = document.getElementById("obs-panel-status");
    if (panelStatus) {
        panelStatus.innerHTML = '<span class="text-blue-400">Connecting...</span>';
    }
}

// Sync OBS panel UI when connected
function syncOBSPanelUI() {
    // Sync password
    const panelPassword = document.getElementById("obs-panel-password");
    const mgPassword = document.getElementById("mg-obs-password");
    if (panelPassword && mgPassword) {
        panelPassword.value = mgPassword.value;
    }
    
    // Sync profile dropdown
    const panelProfile = document.getElementById("obs-panel-profile");
    const mgProfile = document.getElementById("mg-obs-profile");
    if (panelProfile && mgProfile) {
        panelProfile.innerHTML = mgProfile.innerHTML;
        panelProfile.value = mgProfile.value;
    }
    
    // Update status
    const panelStatus = document.getElementById("obs-panel-status");
    const mgStatus = document.getElementById("mg-obs-status");
    if (panelStatus && mgStatus) {
        panelStatus.innerHTML = mgStatus.innerHTML;
    }
}

// Update OBS panel streaming status
function updateOBSPanelStreamingStatus(statusHTML) {
    const panelStreamingStatus = document.getElementById("obs-panel-streaming-status");
    if (panelStreamingStatus) {
        panelStreamingStatus.innerHTML = statusHTML;
    }
}

// OBS Preview polling
let obsPreviewInterval = null;
let obsPIPInterval = null;
let isPIPVisible = false;

// Toggle OBS Preview PIP window
function toggleOBSPreviewPIP() {
    const pip = document.getElementById("obs-preview-pip");
    if (!pip) return;
    
    isPIPVisible = !isPIPVisible;
    if (isPIPVisible) {
        pip.style.display = 'block';
        // Position in top-right corner if not already positioned
        if (!pip.dataset.hasPosition) {
            pip.style.top = '80px';
            pip.style.right = '20px';
            pip.style.left = 'auto';
        }
        startOBSPreviewPIP();
    } else {
        pip.style.display = 'none';
        stopOBSPreviewPIP();
    }
}

// Make PIP draggable
let isDragging = false;
let dragOffset = { x: 0, y: 0 };

// Initialize dragging when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOBSPIPDragging);
} else {
    initOBSPIPDragging();
}

function initOBSPIPDragging() {
    const pip = document.getElementById("obs-preview-pip");
    if (!pip) return;
    
    const header = pip.querySelector('.pip-header');
    if (!header) return;
    
    header.addEventListener('mousedown', (e) => {
        if (e.target.classList.contains('pip-close')) return;
        isDragging = true;
        pip.classList.add('dragging');
        const rect = pip.getBoundingClientRect();
        dragOffset.x = e.clientX - rect.left;
        dragOffset.y = e.clientY - rect.top;
        e.preventDefault();
        e.stopPropagation();
    });
    
    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const x = e.clientX - dragOffset.x;
        const y = e.clientY - dragOffset.y;
        
        // Keep within viewport bounds
        const maxX = window.innerWidth - pip.offsetWidth;
        const maxY = window.innerHeight - pip.offsetHeight;
        
        // Remove right property and set left/top explicitly
        pip.style.removeProperty('right');
        pip.style.left = Math.max(0, Math.min(x, maxX)) + 'px';
        pip.style.top = Math.max(0, Math.min(y, maxY)) + 'px';
        pip.dataset.hasPosition = 'true';
    });
    
    document.addEventListener('mouseup', () => {
        if (isDragging) {
            isDragging = false;
            pip.classList.remove('dragging');
        }
    });
}

// Start OBS preview updates
async function startOBSPreview() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        return;
    }
    
    // Stop any existing preview
    stopOBSPreview();
    
    try {
        const sceneList = await sendOBSRequest("GetSceneList");
        if (sceneList && sceneList.currentProgramSceneName) {
            updateOBSPreview();
            // Update scene name every 2 seconds
            obsPreviewInterval = setInterval(updateOBSPreview, 2000);
        }
    } catch (error) {
        console.error("Error starting OBS preview:", error);
    }
}

// Start OBS Preview PIP with video frames
async function startOBSPreviewPIP() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        return;
    }
    
    stopOBSPreviewPIP();
    updateOBSPreviewPIP();
    // Update preview every 500ms for smooth video
    obsPIPInterval = setInterval(updateOBSPreviewPIP, 500);
}

// Stop OBS Preview PIP
function stopOBSPreviewPIP() {
    if (obsPIPInterval) {
        clearInterval(obsPIPInterval);
        obsPIPInterval = null;
    }
}

// Stop OBS preview updates
function stopOBSPreview() {
    if (obsPreviewInterval) {
        clearInterval(obsPreviewInterval);
        obsPreviewInterval = null;
    }
    stopOBSPreviewPIP();
    const previewEl = document.getElementById("obs-preview");
    if (previewEl) {
        previewEl.innerHTML = '<div class="text-[10px]">OBS</div>';
    }
}

// Update OBS preview - show scene name and status in small box
async function updateOBSPreview() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        return;
    }
    
    const previewEl = document.getElementById("obs-preview");
    const previewStatusEl = document.getElementById("obs-preview-status");
    
    try {
        const sceneList = await sendOBSRequest("GetSceneList");
        const streamStatus = await sendOBSRequest("GetStreamStatus");
        
        if (!sceneList || !sceneList.currentProgramSceneName) {
            if (previewEl) previewEl.innerHTML = '<div class="text-[10px]">OBS</div>';
            return;
        }
        
        const sceneName = sceneList.currentProgramSceneName;
        const isStreaming = streamStatus && streamStatus.outputActive;
        const statusText = isStreaming ? '●' : '○';
        const statusColor = isStreaming ? 'text-red-400' : 'text-gray-400';
        
        if (previewEl) {
            previewEl.innerHTML = `
                <div class="flex flex-col items-center justify-center h-full">
                    <div class="${statusColor} text-xs">${statusText}</div>
                    <div class="text-gray-300 text-[8px] text-center truncate w-full">${sceneName}</div>
                </div>
            `;
        }
        if (previewStatusEl) {
            previewStatusEl.textContent = sceneName;
        }
    } catch (error) {
        // Ignore errors
    }
}

// Update OBS Preview PIP with actual video frames
async function updateOBSPreviewPIP() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN || !isPIPVisible) {
        return;
    }
    
    const pipContent = document.getElementById("obs-preview-pip-content");
    if (!pipContent) return;
    
    try {
        const sceneList = await sendOBSRequest("GetSceneList");
        if (!sceneList || !sceneList.currentProgramSceneName) {
            pipContent.innerHTML = '<div class="text-gray-400 text-sm p-4">No scene active</div>';
            return;
        }
        
        // Get screenshot of the program output (larger for bigger PIP)
        const screenshot = await sendOBSRequest("GetSourceScreenshot", {
            sourceName: sceneList.currentProgramSceneName,
            imageFormat: "png",
            imageWidth: 480,
            imageHeight: 270,
            imageCompressionQuality: 70
        });
        
        if (screenshot && screenshot.imageData) {
            // Check if imageData already has data URI prefix
            const imageSrc = screenshot.imageData.startsWith('data:') 
                ? screenshot.imageData 
                : `data:image/png;base64,${screenshot.imageData}`;
            pipContent.innerHTML = `<img src="${imageSrc}" class="w-full h-full object-contain" alt="OBS Preview" />`;
        } else {
            pipContent.innerHTML = `<div class="text-gray-400 text-sm p-4">Scene: ${sceneList.currentProgramSceneName}</div>`;
        }
    } catch (error) {
        // Silently fail - preview might not be available
        console.log("Preview update failed:", error.message);
    }
}

// Helper function to send OBS WebSocket requests
async function sendOBSRequest(requestType, requestData = {}) {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        throw new Error("OBS WebSocket is not connected");
    }
    
    return new Promise((resolve, reject) => {
        const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const message = {
            op: 6, // Request
            d: {
                requestType: requestType,
                requestId: requestId,
                requestData: requestData
            }
        };
        
        const timeout = setTimeout(() => {
            obsPendingRequests.delete(requestId);
            reject(new Error(`OBS request timeout: ${requestType}`));
        }, 10000);
        
        // Store the resolver/rejector
        obsPendingRequests.set(requestId, { resolve, reject, timeout, requestType });
        
        console.log(`Sending OBS request: ${requestType}`, requestData);
        obsWebSocket.send(JSON.stringify(message));
    });
}

// Get RTMP URL based on region
function getRTMPURL(region) {
    const regionMap = {
        'na': 'rtls-ingress-prod-na.agoramdn.com',
        'eu': 'rtls-ingress-prod-eu.agoramdn.com',
        'ap': 'rtls-ingress-prod-ap.agoramdn.com',
        'cn': 'rtls-ingress-prod-cn.agoramdn.com'
    };
    return regionMap[region] || regionMap['na'];
}

// List OBS profiles
async function listOBSProfiles() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    try {
        const response = await sendOBSRequest("GetProfileList");
        const profileSelect = document.getElementById("mg-obs-profile");
        const panelProfileSelect = document.getElementById("obs-panel-profile");
        
        const updateSelect = (select) => {
            if (!select) return;
            const currentValue = select.value;
            select.innerHTML = '<option value="">Select a profile...</option>';
            
            // Add "Create New" option for panel select
            if (select.id === "obs-panel-profile") {
                const createOption = document.createElement('option');
                createOption.value = "__create_new__";
                createOption.textContent = "+ Create New";
                select.appendChild(createOption);
            }
            
            if (response.profiles && response.profiles.length > 0) {
                response.profiles.forEach(profile => {
                    const option = document.createElement('option');
                    option.value = profile;
                    option.textContent = profile;
                    if (response.currentProfileName === profile || currentValue === profile) {
                        option.selected = true;
                    }
                    select.appendChild(option);
                });
            }
        };
        
        updateSelect(profileSelect);
        updateSelect(panelProfileSelect);
        
        showPopup("Profiles loaded successfully");
    } catch (error) {
        showPopup(`Error loading profiles: ${error.message}`);
        console.error("Error listing OBS profiles:", error);
    }
}

// Handle profile select change - show input for "Create New"
function handleProfileSelectChange(select) {
    const newProfileInput = document.getElementById("obs-panel-new-profile-name");
    if (!newProfileInput) return;
    
    if (select.value === "__create_new__") {
        newProfileInput.classList.remove("hidden");
        newProfileInput.focus();
    } else {
        newProfileInput.classList.add("hidden");
        newProfileInput.value = "";
    }
}

// Create new OBS profile
async function createOBSProfile() {
    const profileNameInput = document.getElementById("mg-obs-new-profile-name");
    if (!profileNameInput) return;
    
    const profileName = profileNameInput.value;
    if (!profileName) {
        showPopup("Please enter a profile name");
        return;
    }
    
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    try {
        await sendOBSRequest("CreateProfile", { profileName: profileName });
        showPopup(`Profile "${profileName}" created successfully`);
        profileNameInput.value = "";
        await listOBSProfiles();
        // Select the new profile
        const profileSelect = document.getElementById("mg-obs-profile");
        if (profileSelect) profileSelect.value = profileName;
    } catch (error) {
        showPopup(`Error creating profile: ${error.message}`);
        console.error("Error creating OBS profile:", error);
    }
}

// Update OBS profile with recommended settings
async function updateOBSProfile() {
    console.log("updateOBSProfile called");
    const profileSelect = document.getElementById("mg-obs-profile");
    const panelProfileSelect = document.getElementById("obs-panel-profile");
    const newProfileInput = document.getElementById("obs-panel-new-profile-name");
    
    console.log("Profile selects:", { 
        profileSelect: !!profileSelect, 
        panelProfileSelect: !!panelProfileSelect,
        panelValue: panelProfileSelect?.value,
        profileValue: profileSelect?.value
    });
    
    // Check if creating new profile
    if (panelProfileSelect && panelProfileSelect.value === "__create_new__") {
        console.log("Creating new profile...");
        const newProfileName = newProfileInput ? newProfileInput.value.trim() : "";
        if (!newProfileName) {
            showPopup("Please enter a profile name (press Enter or click Update)");
            if (newProfileInput) newProfileInput.focus();
            return;
        }
        // Create the profile first
        try {
            await sendOBSRequest("CreateProfile", { profileName: newProfileName });
            
            // Set the new profile as current
            await sendOBSRequest("SetCurrentProfile", { profileName: newProfileName });
            
            // Get current stream key from Media Gateway if it exists
            const streamKeyEl = document.getElementById("mg-stream-key");
            const currentStreamKey = streamKeyEl ? streamKeyEl.value.trim() : "";
            
            // Get region for RTMP URL
            refreshCredentials();
            const currentRegion = region || localStorage.getItem("agoraRegion") || "na";
            const rtmpServer = getRTMPURL(currentRegion);
            const rtmpURL = `rtmp://${rtmpServer}/live`;
            
            // Set stream service settings to rtmp_custom immediately after creating profile
            await sendOBSRequest("SetStreamServiceSettings", {
                streamServiceType: "rtmp_custom",
                streamServiceSettings: {
                    server: rtmpURL, // Always set the server URL
                    key: currentStreamKey || "" // Set key if available
                }
            });
            
            showPopup(`Profile "${newProfileName}" created${currentStreamKey ? ' with RTMP settings' : ''}!`);
            if (newProfileInput) newProfileInput.value = "";
            if (newProfileInput) newProfileInput.classList.add("hidden");
            
            // Refresh profiles list and select the new one
            await listOBSProfiles();
            
            // Wait a bit for the dropdown to update, then select the new profile
            setTimeout(() => {
                if (panelProfileSelect) {
                    panelProfileSelect.value = newProfileName;
                    // Trigger change event to sync
                    panelProfileSelect.dispatchEvent(new Event('change'));
                }
                if (profileSelect) {
                    profileSelect.value = newProfileName;
                }
            }, 100);
            
            return; // Exit early since we've already set everything up
        } catch (error) {
            showPopup(`Error creating profile: ${error.message}`);
            console.error("Error creating OBS profile:", error);
            return;
        }
    }
    
    // Get profile name from either select
    const profileName = (profileSelect && profileSelect.value) || (panelProfileSelect && panelProfileSelect.value);
    
    // Sync the values
    if (profileSelect && panelProfileSelect) {
        profileSelect.value = profileName;
        panelProfileSelect.value = profileName;
    }
    if (!profileName || profileName === "__create_new__") {
        showPopup("Please select a profile to update");
        return;
    }
    
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        console.log("OBS not connected");
        showPopup("Please connect to OBS first");
        return;
    }
    
    // Status element is optional - use popup if not found
    const statusEl = document.getElementById("mg-obs-profile-status");
    const panelStatusEl = document.getElementById("obs-panel-status");
    
    console.log("Updating profile:", profileName);
    console.log("Status elements:", { statusEl: !!statusEl, panelStatusEl: !!panelStatusEl });
    
    const statusMessage = "Updating profile settings...";
    if (statusEl) statusEl.textContent = statusMessage;
    if (panelStatusEl) panelStatusEl.textContent = statusMessage;
    
    try {
        console.log("Setting current profile to:", profileName);
        // Set the profile first
        const setProfileResult = await sendOBSRequest("SetCurrentProfile", { profileName: profileName });
        console.log("Profile set successfully:", setProfileResult);
        
        // Small delay to ensure profile switch is processed
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Get current stream key from Media Gateway if it exists
        const streamKeyEl = document.getElementById("mg-stream-key");
        const currentStreamKey = streamKeyEl ? streamKeyEl.value.trim() : "";
        
        // Get region for RTMP URL
        refreshCredentials();
        const currentRegion = region || localStorage.getItem("agoraRegion") || "na";
        const rtmpServer = getRTMPURL(currentRegion);
        const rtmpURL = `rtmp://${rtmpServer}/live`;
        
        // Update output settings (streaming) - use rtmp_custom for Custom RTMP service
        // Always set rtmp_custom with server URL, even if no stream key yet
        console.log("Setting stream service settings:", {
            type: "rtmp_custom",
            server: rtmpURL,
            hasKey: !!currentStreamKey
        });
        await sendOBSRequest("SetStreamServiceSettings", {
            streamServiceType: "rtmp_custom",
            streamServiceSettings: {
                server: rtmpURL, // Always set the server URL
                key: currentStreamKey || "" // Set key if available
            }
        });
        console.log("Stream service settings updated");
        
        // Note: OBS WebSocket v5 allows updating:
        // - Stream Service Settings (we're doing this) ✓
        // - Video Settings (base/output resolution, FPS) - via SetVideoSettings
        // - Output Settings (encoder, bitrate, etc.) - mostly read-only, must be set in OBS UI
        // - Scene settings (scenes, sources)
        // - Source settings (individual source properties)
        
        // Try to get current settings for logging
        try {
            const currentVideoSettings = await sendOBSRequest("GetVideoSettings");
            console.log("Current video settings:", currentVideoSettings);
            // Video settings can be updated with SetVideoSettings, but we'll leave them as-is
            // to avoid changing user's preferred resolution/FPS
        } catch (e) {
            console.log("Could not get video settings:", e.message);
        }
        
        // Verify the settings were applied
        let verified = false;
        try {
            const verify = await sendOBSRequest("GetStreamServiceSettings");
            verified = verify && verify.streamServiceType === "rtmp_custom";
            console.log("Verified stream service settings:", {
                type: verify.streamServiceType,
                server: verify.streamServiceSettings?.server,
                keySet: !!verify.streamServiceSettings?.key
            });
        } catch (e) {
            console.log("Could not verify settings:", e);
        }
        
        const successMessage = `Profile updated! ${verified ? '✓ Set to Custom RTMP' : 'Settings applied.'} ${currentStreamKey ? 'RTMP URL and stream key have been set.' : 'Note: Stream key not set yet. Create a Media Gateway stream key first.'}`;
        
        if (statusEl) {
            statusEl.innerHTML = `
                <div class="text-yellow-400 text-sm">
                    <p class="font-semibold mb-2">${successMessage}</p>
                    <p class="text-xs mt-2">You must manually verify these settings in OBS Settings → Output tab:</p>
                    <ul class="list-disc list-inside space-y-1 text-xs mt-1">
                        <li>Bitrate: maximum 3500 kbps</li>
                        <li>Keyframe Interval: "2 s"</li>
                        <li>Rate Control: "CBR"</li>
                        <li>Tune: "zerolatency"</li>
                    </ul>
                </div>
            `;
        }
        if (panelStatusEl) {
            panelStatusEl.textContent = verified ? "✓ Custom RTMP" : "Updated";
        }
        showPopup("Profile updated! " + (verified ? "Set to Custom RTMP. " : "") + (currentStreamKey ? "RTMP URL and stream key set." : "Create a stream key to set RTMP URL."));
    } catch (error) {
        const errorMessage = `Error: ${error.message}`;
        if (statusEl) {
            statusEl.innerHTML = `<span class="text-red-400">${errorMessage}</span>`;
        }
        if (panelStatusEl) {
            panelStatusEl.textContent = "Error";
        }
        showPopup(`Error updating profile: ${error.message}`);
        console.error("Error updating OBS profile:", error);
    }
}

// Open OBS Settings Modal
async function openOBSSettingsModal() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    const modal = document.getElementById("obsSettingsModal");
    const content = document.getElementById("obs-settings-content");
    if (!modal || !content) return;
    
    modal.classList.remove("hidden");
    content.innerHTML = '<p class="text-gray-400">Loading settings...</p>';
    
    try {
        // Determine which output to use - try adv_stream first (Advanced mode)
        let outputName = "adv_stream";
        let isAdvancedMode = true;
        let outputSettings = null;
        
        // Try to get output settings for adv_stream first to detect mode
        // Always check fresh - don't cache mode detection
        try {
            outputSettings = await sendOBSRequest("GetOutputSettings", { outputName: "adv_stream" });
            // If successful, we're in Advanced mode
            isAdvancedMode = true;
            outputName = "adv_stream";
            console.log("OBS is in Advanced Mode - adv_stream output found");
        } catch (e) {
            const errorMsg = e.message || String(e) || "";
            console.log("Checking OBS mode - adv_stream error:", errorMsg);
            // Check for various error messages that indicate Simple mode
            if (errorMsg.includes("No output was found") || 
                errorMsg.includes("not found") || 
                errorMsg.includes("does not exist") ||
                errorMsg.includes("Invalid output name")) {
                isAdvancedMode = false;
                outputName = ""; // No specific output name for Simple mode
                outputSettings = { error: errorMsg, isSimpleMode: true };
                console.log("OBS is in Simple Mode - adv_stream not available");
            } else {
                // Other error - might be connection issue, but assume Simple mode for safety
                isAdvancedMode = false;
                outputSettings = { error: errorMsg, isSimpleMode: true };
                console.log("Assuming Simple Mode due to error:", errorMsg);
            }
        }
        
        // Fetch other OBS settings in parallel
        const [videoSettings, streamServiceSettings, sceneList] = await Promise.all([
            sendOBSRequest("GetVideoSettings").catch(e => ({ error: e.message })),
            sendOBSRequest("GetStreamServiceSettings").catch(e => ({ error: e.message })),
            sendOBSRequest("GetSceneList").catch(e => ({ error: e.message }))
        ]);
        
        let html = '<div class="space-y-6">';
        
        // Video Settings
        html += '<div class="modern-panel p-4">';
        html += '<h3 class="text-lg font-semibold mb-3">Video Settings</h3>';
        if (videoSettings.error) {
            html += `<p class="text-red-400 text-sm">Error: ${videoSettings.error}</p>`;
        } else {
            html += '<div class="grid grid-cols-2 gap-3">';
            html += `<div><label class="text-sm text-gray-400">Base Width</label><input type="number" id="obs-video-base-width" value="${videoSettings.baseWidth || ''}" class="w-full" /></div>`;
            html += `<div><label class="text-sm text-gray-400">Base Height</label><input type="number" id="obs-video-base-height" value="${videoSettings.baseHeight || ''}" class="w-full" /></div>`;
            html += `<div><label class="text-sm text-gray-400">Output Width</label><input type="number" id="obs-video-output-width" value="${videoSettings.outputWidth || ''}" class="w-full" /></div>`;
            html += `<div><label class="text-sm text-gray-400">Output Height</label><input type="number" id="obs-video-output-height" value="${videoSettings.outputHeight || ''}" class="w-full" /></div>`;
            
            // FPS - use common values dropdown instead of numerator/denominator
            const currentFPS = videoSettings.fpsNumerator && videoSettings.fpsDenominator 
                ? Math.round(videoSettings.fpsNumerator / videoSettings.fpsDenominator) 
                : 30;
            const commonFPS = [15, 24, 25, 30, 48, 50, 60];
            html += `<div class="col-span-2"><label class="text-sm text-gray-400">FPS (Frames Per Second)</label>`;
            html += `<select id="obs-video-fps" class="w-full">`;
            commonFPS.forEach(fps => {
                const selected = currentFPS === fps ? 'selected' : '';
                html += `<option value="${fps}" ${selected}>${fps} fps</option>`;
            });
            // Add custom option if current FPS is not in common list
            if (!commonFPS.includes(currentFPS) && currentFPS > 0) {
                html += `<option value="${currentFPS}" selected>${currentFPS} fps (current)</option>`;
            }
            html += `</select></div>`;
            html += '</div>';
        }
        html += '</div>';
        
        // Stream Service Settings
        html += '<div class="modern-panel p-4">';
        html += '<h3 class="text-lg font-semibold mb-3">Stream Service Settings</h3>';
        if (streamServiceSettings.error) {
            html += `<p class="text-red-400 text-sm">Error: ${streamServiceSettings.error}</p>`;
        } else {
            html += '<div class="space-y-3">';
            html += `<div><label class="text-sm text-gray-400">Service Type</label><input type="text" id="obs-stream-service-type" value="${streamServiceSettings.streamServiceType || ''}" class="w-full" readonly /></div>`;
            html += `<div><label class="text-sm text-gray-400">Server</label><input type="text" id="obs-stream-server" value="${streamServiceSettings.streamServiceSettings?.server || ''}" class="w-full" /></div>`;
            html += `<div><label class="text-sm text-gray-400">Stream Key</label><input type="password" id="obs-stream-key" value="${streamServiceSettings.streamServiceSettings?.key || ''}" class="w-full" /></div>`;
            html += '</div>';
        }
        html += '</div>';
        
        // Output Settings (editable fields)
        html += '<div class="modern-panel p-4">';
        html += '<h3 class="text-lg font-semibold mb-3">Output Settings</h3>';
        
        // Show mode indicator
        if (!isAdvancedMode) {
            html += '<div class="mb-3 p-3 bg-yellow-500/20 border border-yellow-500/50 rounded-lg">';
            html += '<p class="text-yellow-300 text-sm font-semibold mb-1">⚠️ OBS is in Simple Mode</p>';
            html += '<p class="text-yellow-200 text-xs">To access advanced output settings (bitrate, keyframe interval, rate control, tune), switch OBS to Advanced Mode:</p>';
            html += '<ol class="text-yellow-200 text-xs list-decimal list-inside mt-2 space-y-1">';
            html += '<li>Open OBS Studio</li>';
            html += '<li>Go to Settings → Output</li>';
            html += '<li>Change "Output Mode" from "Simple" to "Advanced"</li>';
            html += '<li>Click "OK" to save</li>';
            html += '<li>Click "🔄 Refresh" button above to reload settings</li>';
            html += '</ol>';
            html += '</div>';
        } else {
            html += '<div class="mb-3 p-2 bg-green-500/20 border border-green-500/50 rounded-lg">';
            html += '<p class="text-green-300 text-xs">✓ OBS is in Advanced Mode - Full settings available</p>';
            html += '</div>';
        }
        
        if (outputSettings.error) {
            const errorMsg = outputSettings.error.includes("No output was found") 
                ? `Output "${outputName}" not found. ${!isAdvancedMode ? 'OBS is in Simple Mode - switch to Advanced Mode to access these settings.' : 'This output may not be available.'}`
                : outputSettings.error;
            html += `<p class="text-yellow-400 text-sm mb-3">Note: ${errorMsg}</p>`;
            // Still show editable fields even if we can't fetch current values (only if in Advanced mode)
            if (isAdvancedMode) {
                html += '<div class="space-y-3">';
                html += '<div><label class="text-sm text-gray-400">Bitrate (kbps)</label><input type="number" id="obs-output-bitrate" placeholder="e.g. 3500" class="w-full" /></div>';
                html += '<div><label class="text-sm text-gray-400">Keyframe Interval (seconds)</label><input type="number" id="obs-output-keyframe" placeholder="e.g. 2" step="0.1" class="w-full" /></div>';
                html += '<div><label class="text-sm text-gray-400">Rate Control</label><select id="obs-output-rate-control" class="w-full"><option value="CBR">CBR</option><option value="VBR">VBR</option><option value="ABR">ABR</option></select></div>';
                html += '<div><label class="text-sm text-gray-400">Tune</label><select id="obs-output-tune" class="w-full"><option value="zerolatency">zerolatency</option><option value="lowlatency">lowlatency</option><option value="">None</option></select></div>';
                html += '</div>';
                html += '<p class="text-yellow-400 text-xs mt-2">Note: These settings may need to be set manually in OBS Settings → Output tab if the API doesn\'t support them.</p>';
            } else {
                html += '<p class="text-gray-400 text-sm">Switch to Advanced Mode to configure these settings.</p>';
            }
        } else {
            const output = outputSettings.outputSettings || {};
            html += '<div class="space-y-3">';
            html += `<div><label class="text-sm text-gray-400">Encoder</label><input type="text" value="${outputSettings.encoderName || 'N/A'}" class="w-full" readonly /></div>`;
            html += `<div><label class="text-sm text-gray-400">Video Encoder</label><input type="text" value="${outputSettings.videoEncoderId || 'N/A'}" class="w-full" readonly /></div>`;
            html += `<div><label class="text-sm text-gray-400">Audio Encoder</label><input type="text" value="${outputSettings.audioEncoderId || 'N/A'}" class="w-full" readonly /></div>`;
            html += `<div><label class="text-sm text-gray-400">Bitrate (kbps)</label><input type="number" id="obs-output-bitrate" value="${output.bitrate || output.videoBitrate || ''}" placeholder="e.g. 3500" class="w-full" /></div>`;
            html += `<div><label class="text-sm text-gray-400">Keyframe Interval (seconds)</label><input type="number" id="obs-output-keyframe" value="${output.keyint_sec || output.keyframeInterval || ''}" placeholder="e.g. 2" step="0.1" class="w-full" /></div>`;
            html += `<div><label class="text-sm text-gray-400">Rate Control</label><select id="obs-output-rate-control" class="w-full"><option value="CBR" ${(output.rate_control || output.rateControl || 'CBR') === 'CBR' ? 'selected' : ''}>CBR</option><option value="VBR" ${(output.rate_control || output.rateControl) === 'VBR' ? 'selected' : ''}>VBR</option><option value="ABR" ${(output.rate_control || output.rateControl) === 'ABR' ? 'selected' : ''}>ABR</option></select></div>`;
            html += `<div><label class="text-sm text-gray-400">Tune</label><select id="obs-output-tune" class="w-full"><option value="zerolatency" ${(output.tune || 'zerolatency') === 'zerolatency' ? 'selected' : ''}>zerolatency</option><option value="lowlatency" ${output.tune === 'lowlatency' ? 'selected' : ''}>lowlatency</option><option value="" ${!output.tune ? 'selected' : ''}>None</option></select></div>`;
            html += '</div>';
            html += '<p class="text-yellow-400 text-xs mt-2">Note: Some output settings may need to be set manually in OBS Settings → Output tab if the API doesn\'t support them.</p>';
        }
        html += '</div>';
        
        // Scene List
        html += '<div class="modern-panel p-4">';
        html += '<h3 class="text-lg font-semibold mb-3">Scenes</h3>';
        if (sceneList.error) {
            html += `<p class="text-red-400 text-sm">Error: ${sceneList.error}</p>`;
        } else {
            html += '<div class="space-y-2">';
            if (sceneList.scenes && sceneList.scenes.length > 0) {
                sceneList.scenes.forEach((scene, idx) => {
                    const isCurrent = scene.sceneName === sceneList.currentProgramSceneName;
                    html += `<div class="flex items-center gap-2 p-2 bg-slate-700/50 rounded ${isCurrent ? 'border border-blue-500' : ''}">`;
                    html += `<span class="text-sm">${scene.sceneName}</span>`;
                    if (isCurrent) html += '<span class="text-xs text-blue-400">(Current)</span>';
                    html += `<span class="text-xs text-gray-400">(${scene.sceneIndex} sources)</span>`;
                    html += '</div>';
                });
            } else {
                html += '<p class="text-gray-400 text-sm">No scenes found</p>';
            }
            html += '</div>';
        }
        html += '</div>';
        
        html += '</div>';
        // Store the output name for saving
        html += `<input type="hidden" id="obs-current-output-name" value="${outputName}" />`;
        html += `<input type="hidden" id="obs-is-advanced-mode" value="${isAdvancedMode}" />`;
        content.innerHTML = html;
    } catch (error) {
        content.innerHTML = `<p class="text-red-400">Error loading settings: ${error.message}</p>`;
        console.error("Error loading OBS settings:", error);
    }
}

// Close OBS Settings Modal
function closeOBSSettingsModal() {
    const modal = document.getElementById("obsSettingsModal");
    if (modal) {
        modal.classList.add("hidden");
    }
}

// Save OBS Settings
async function saveOBSSettings() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    try {
        // Get video settings
        const baseWidth = parseInt(document.getElementById("obs-video-base-width")?.value);
        const baseHeight = parseInt(document.getElementById("obs-video-base-height")?.value);
        const outputWidth = parseInt(document.getElementById("obs-video-output-width")?.value);
        const outputHeight = parseInt(document.getElementById("obs-video-output-height")?.value);
        const fps = parseInt(document.getElementById("obs-video-fps")?.value);
        
        // Convert FPS to numerator/denominator (common values use 1/1)
        const fpsNumerator = fps || 30;
        const fpsDenominator = 1;
        
        // Update video settings if values are provided
        if (baseWidth && baseHeight && outputWidth && outputHeight && fps) {
            try {
                await sendOBSRequest("SetVideoSettings", {
                    baseWidth,
                    baseHeight,
                    outputWidth,
                    outputHeight,
                    fpsNumerator: fpsNumerator,
                    fpsDenominator: fpsDenominator
                });
                showPopup("Video settings updated!");
            } catch (e) {
                showPopup(`Error updating video settings: ${e.message}`);
            }
        }
        
        // Update stream service settings
        const streamServer = document.getElementById("obs-stream-server")?.value;
        const streamKey = document.getElementById("obs-stream-key")?.value;
        if (streamServer !== undefined) {
            try {
                await sendOBSRequest("SetStreamServiceSettings", {
                    streamServiceType: "rtmp_custom",
                    streamServiceSettings: {
                        server: streamServer,
                        key: streamKey || ""
                    }
                });
                showPopup("Stream service settings updated!");
            } catch (e) {
                showPopup(`Error updating stream settings: ${e.message}`);
            }
        }
        
        // Try to update output settings (may not be fully supported)
        const outputName = document.getElementById("obs-current-output-name")?.value || "adv_stream";
        const isAdvancedMode = document.getElementById("obs-is-advanced-mode")?.value === "true";
        const outputBitrate = document.getElementById("obs-output-bitrate")?.value;
        const outputKeyframe = document.getElementById("obs-output-keyframe")?.value;
        const outputRateControl = document.getElementById("obs-output-rate-control")?.value;
        const outputTune = document.getElementById("obs-output-tune")?.value;
        
        if (!isAdvancedMode) {
            showPopup("Output settings can only be changed in Advanced Mode. Please switch OBS to Advanced Mode in Settings → Output.");
            return;
        }
        
        if (outputBitrate || outputKeyframe || outputRateControl || outputTune) {
            try {
                // Note: SetOutputSettings may not support all fields, but we'll try
                const outputSettingsUpdate = {};
                if (outputBitrate) outputSettingsUpdate.bitrate = parseInt(outputBitrate);
                if (outputKeyframe) outputSettingsUpdate.keyint_sec = parseFloat(outputKeyframe);
                if (outputRateControl) outputSettingsUpdate.rate_control = outputRateControl;
                if (outputTune) outputSettingsUpdate.tune = outputTune;
                
                await sendOBSRequest("SetOutputSettings", {
                    outputName: outputName,
                    outputSettings: outputSettingsUpdate
                });
                showPopup("Output settings updated! (Note: Some settings may require OBS restart or manual configuration)");
            } catch (e) {
                showPopup(`Note: Output settings may need to be set manually in OBS Settings → Output tab. Error: ${e.message}`);
            }
        }
        
        // Refresh the modal to show updated values
        setTimeout(() => {
            openOBSSettingsModal();
        }, 500);
    } catch (error) {
        showPopup(`Error saving settings: ${error.message}`);
        console.error("Error saving OBS settings:", error);
    }
}

// View required OBS settings
async function viewRequiredOBSSettings() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    try {
        const videoSettings = await sendOBSRequest("GetVideoSettings");
        const streamSettings = await sendOBSRequest("GetStreamServiceSettings");
        
        const statusEl = document.getElementById("mg-obs-profile-status");
        if (!statusEl) return;
        
        statusEl.innerHTML = `
            <div class="text-sm space-y-2">
                <p class="font-semibold">Current OBS Settings:</p>
                <div class="modern-panel p-2">
                    <p><strong>Video Settings:</strong></p>
                    <p>Base Resolution: ${videoSettings.baseWidth}x${videoSettings.baseHeight}</p>
                    <p>Output Resolution: ${videoSettings.outputWidth}x${videoSettings.outputHeight}</p>
                    <p>FPS: ${videoSettings.fpsNumerator}/${videoSettings.fpsDenominator}</p>
                </div>
                <div class="modern-panel p-2">
                    <p><strong>Stream Settings:</strong></p>
                    <p>Service: ${streamSettings.streamServiceType || 'Not set'}</p>
                    <p>Server: ${streamSettings.streamServiceSettings?.server || 'Not set'}</p>
                    <p>Stream Key: ${streamSettings.streamServiceSettings?.key ? '***' + streamSettings.streamServiceSettings.key.slice(-4) : 'Not set'}</p>
                </div>
                <p class="text-yellow-400 text-xs mt-2">Note: Some settings (Bitrate, Keyframe Interval, Rate Control, Tune) must be checked manually in OBS Settings → Output tab.</p>
            </div>
        `;
    } catch (error) {
        showPopup(`Error viewing settings: ${error.message}`);
        console.error("Error viewing OBS settings:", error);
    }
}

// Set stream key and RTMP URL in OBS
async function setOBSStreamKey(streamKey) {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        console.log("OBS not connected, skipping stream key setup");
        return;
    }
    
    try {
        // Get the current region from settings (refresh to ensure latest value)
        refreshCredentials();
        const currentRegion = region || localStorage.getItem("region") || "na";
        const rtmpServer = getRTMPURL(currentRegion);
        const rtmpURL = `rtmp://${rtmpServer}/live`;
        
        console.log(`Setting OBS stream key with region: ${currentRegion}, server: ${rtmpServer}`);
        
        // First, get current stream service settings to preserve other settings
        let currentSettings = {};
        try {
            const current = await sendOBSRequest("GetStreamServiceSettings");
            if (current && current.streamServiceSettings) {
                currentSettings = current.streamServiceSettings;
            }
        } catch (e) {
            console.log("Could not get current stream settings, using defaults");
        }
        
        // Update with new server and key - use rtmp_custom for Custom RTMP service
        await sendOBSRequest("SetStreamServiceSettings", {
            streamServiceType: "rtmp_custom",
            streamServiceSettings: {
                server: rtmpURL,
                key: streamKey
            }
        });
        
        showPopup("Stream key and RTMP URL set in OBS successfully!");
        console.log(`OBS stream settings updated: Server=${rtmpURL}, Key=${streamKey.substring(0, 10)}...`);
        
        // Verify the settings were applied
        try {
            const verify = await sendOBSRequest("GetStreamServiceSettings");
            console.log("Verified OBS stream settings:", {
                server: verify.streamServiceSettings?.server,
                keySet: !!verify.streamServiceSettings?.key
            });
        } catch (e) {
            console.log("Could not verify settings:", e);
        }
    } catch (error) {
        console.error("Error setting OBS stream key:", error);
        showPopup(`Warning: Could not set stream key in OBS: ${error.message}`);
    }
}

// Start OBS streaming
async function startOBSStream() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    const statusEl = document.getElementById("mg-obs-streaming-status");
    const statusText = "Starting stream...";
    if (statusEl) statusEl.textContent = statusText;
    updateOBSPanelStreamingStatus(`<span class="text-blue-400">${statusText}</span>`);
    
    try {
        await sendOBSRequest("StartStream", {});
        const successHTML = '<span class="text-green-400">Stream start requested</span>';
        if (statusEl) statusEl.innerHTML = successHTML;
        updateOBSPanelStreamingStatus(successHTML);
        showPopup("Stream start requested");
    } catch (error) {
        const errorHTML = `<span class="text-red-400">Error: ${error.message}</span>`;
        if (statusEl) statusEl.innerHTML = errorHTML;
        updateOBSPanelStreamingStatus(errorHTML);
        showPopup(`Error starting stream: ${error.message}`);
        console.error("Error starting OBS stream:", error);
    }
}

// Stop OBS streaming
async function stopOBSStream() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    const statusEl = document.getElementById("mg-obs-streaming-status");
    const statusText = "Stopping stream...";
    if (statusEl) statusEl.textContent = statusText;
    updateOBSPanelStreamingStatus(`<span class="text-yellow-400">${statusText}</span>`);
    
    try {
        await sendOBSRequest("StopStream", {});
        const successHTML = '<span class="text-yellow-400">Stream stop requested</span>';
        if (statusEl) statusEl.innerHTML = successHTML;
        updateOBSPanelStreamingStatus(successHTML);
        showPopup("Stream stop requested");
    } catch (error) {
        const errorHTML = `<span class="text-red-400">Error: ${error.message}</span>`;
        if (statusEl) statusEl.innerHTML = errorHTML;
        updateOBSPanelStreamingStatus(errorHTML);
        showPopup(`Error stopping stream: ${error.message}`);
        console.error("Error stopping OBS stream:", error);
    }
}

// Get OBS streaming status
async function getOBSStreamStatus() {
    if (!obsWebSocket || obsWebSocket.readyState !== WebSocket.OPEN) {
        showPopup("Please connect to OBS first");
        return;
    }
    
    const statusEl = document.getElementById("mg-obs-streaming-status");
    const statusText = "Checking status...";
    if (statusEl) statusEl.textContent = statusText;
    updateOBSPanelStreamingStatus(`<span class="text-blue-400">${statusText}</span>`);
    
    try {
        const response = await sendOBSRequest("GetStreamStatus", {});
        
        if (response && response.outputActive) {
            const duration = response.totalStreamTime || 0;
            const hours = Math.floor(duration / 3600);
            const minutes = Math.floor((duration % 3600) / 60);
            const seconds = duration % 60;
            const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            
            const statusHTML = `
                <div class="text-sm">
                    <p class="font-semibold text-green-400">✓ Streaming Active</p>
                    <p class="text-xs text-gray-300">Duration: ${timeStr}</p>
                </div>
            `;
            
            if (statusEl) {
                statusEl.innerHTML = `
                    <div class="modern-panel p-2">
                        <p class="font-semibold text-green-400">Streaming Active</p>
                        <p class="text-sm text-gray-300">Duration: ${timeStr}</p>
                        <p class="text-sm text-gray-300">Output Active: Yes</p>
                    </div>
                `;
            }
            updateOBSPanelStreamingStatus(statusHTML);
            showPopup(`Stream is active (${timeStr})`);
        } else {
            const statusHTML = `
                <div class="text-sm">
                    <p class="font-semibold text-gray-400">Stream Not Active</p>
                </div>
            `;
            
            if (statusEl) {
                statusEl.innerHTML = `
                    <div class="modern-panel p-2">
                        <p class="font-semibold text-gray-400">Stream Not Active</p>
                        <p class="text-sm text-gray-300">Output Active: No</p>
                    </div>
                `;
            }
            updateOBSPanelStreamingStatus(statusHTML);
            showPopup("Stream is not active");
        }
    } catch (error) {
        const errorHTML = `<span class="text-red-400 text-sm">Error: ${error.message}</span>`;
        if (statusEl) statusEl.innerHTML = errorHTML;
        updateOBSPanelStreamingStatus(errorHTML);
        showPopup(`Error getting stream status: ${error.message}`);
        console.error("Error getting OBS stream status:", error);
    }
}

// Create-stream-key body: settings.{channel, uid (string), expiresAfter (seconds, 0 = never), templateId}
function buildMediaGatewayStreamKeyBody() {
    const settings = {
        channel: document.getElementById("mg-channel").value.trim(),
        uid: document.getElementById("mg-uid").value.trim() || "333",
        expiresAfter: parseIntOrNull(document.getElementById("mg-expires-after").value) ?? 0
    };
    const templateId = document.getElementById("mg-template-id-create").value.trim();
    if (templateId) settings.templateId = templateId;
    return { settings };
}

async function startMediaGateway() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    
    refreshCredentials();
    const body = buildMediaGatewayStreamKeyBody();
    if (!body.settings.channel) {
        showPopup("Channel Name is required");
        return;
    }
    
    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Creating Media Gateway streaming key...";
    
    try {
        refreshCredentials();
        // Media Gateway requires region in the path
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/streamkeys`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body),
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        const gatewayResult = await response.json();
        responseEl.textContent = JSON.stringify(gatewayResult, null, 2);
        
        // Response format: { status: "success", data: { streamKey, channel, uid, expiresAfter, createdAt } }
        if (gatewayResult.status === "success" && gatewayResult.data && gatewayResult.data.streamKey) {
            mediaGatewayStreamKey = gatewayResult.data.streamKey;
            document.getElementById("mg-stream-key").value = gatewayResult.data.streamKey;
            
            // Get the current region from settings (refresh to ensure latest value)
            refreshCredentials();
            const currentRegion = region || localStorage.getItem("region") || "na";
            const rtmpServer = getRTMPURL(currentRegion);
            const rtmpURL = `rtmp://${rtmpServer}/live`;
            
            console.log(`Created stream key with region: ${currentRegion}, server: ${rtmpServer}`);
            
            document.getElementById("mg-status").innerHTML = `
                <div class="modern-panel p-2">
                    <p class="font-semibold">Stream Key: ${escapeHtml(gatewayResult.data.streamKey)}</p>
                    <p class="text-sm text-gray-400">Channel: ${escapeHtml(gatewayResult.data.channel)}</p>
                    <p class="text-sm text-gray-400">UID: ${escapeHtml(gatewayResult.data.uid)}</p>
                    <p class="text-sm text-gray-400">Expires: ${gatewayResult.data.expiresAfter === 0 ? 'Never' : gatewayResult.data.expiresAfter + ' seconds'}</p>
                    <p class="text-xs text-gray-500 mt-2">OBS Settings: Server: ${rtmpURL}, Key: ${gatewayResult.data.streamKey}</p>
                </div>
            `;
            
            // Automatically set stream key in OBS if connected
            await setOBSStreamKey(gatewayResult.data.streamKey);
            
            showPopup("Media Gateway streaming key created successfully!");
        } else {
            showPopup(`Error: ${gatewayResult.message || "Failed to create streaming key"}`);
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function stopMediaGateway() {
    const keyInput = document.getElementById("mg-stream-key").value;
    if (keyInput) {
        mediaGatewayStreamKey = keyInput;
    }
    let streamKey = mediaGatewayStreamKey;
    if (!streamKey) {
        streamKey = prompt("Enter Stream Key:");
        if (!streamKey) return;
    }
    
    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Deleting Media Gateway streaming key...";
    
    try {
        refreshCredentials();
        // Media Gateway requires region in the path
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/streamkeys/${encodeURIComponent(streamKey)}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        
        // Handle empty response body (200 OK with empty body or 204 No Content)
        const responseText = await response.text();
        let result = {};
        
        if (responseText && responseText.trim() !== "") {
            try {
                result = JSON.parse(responseText);
                responseEl.textContent = JSON.stringify(result, null, 2);
            } catch (e) {
                responseEl.textContent = responseText;
            }
        } else {
            // Empty response body - success
            responseEl.textContent = `Media Gateway stopped successfully (${response.status} ${response.status === 200 ? 'OK' : 'No Content'})`;
        }
        
        // Don't clear the stream key field - keep it for reference
        document.getElementById("mg-status").innerHTML = '<p class="text-sm text-gray-400">Gateway stopped</p>';
        showPopup("Media Gateway stopped successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function queryMediaGateway() {
    const keyInput = document.getElementById("mg-stream-key").value;
    if (!keyInput) {
        showPopup("Please enter a Stream Key in the ID Management section");
        return;
    }
    
    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Querying Media Gateway stream key...";
    
    try {
        refreshCredentials();
        // Media Gateway requires region in the path
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/streamkeys/${encodeURIComponent(keyInput)}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);
        
        if (result.status === "success" && result.data) {
            const data = result.data;
            document.getElementById("mg-status").innerHTML = `
                <div class="modern-panel p-2">
                    <p class="font-semibold">Stream Key: ${escapeHtml(data.streamKey)}</p>
                    <p class="text-sm text-gray-400">Channel: ${escapeHtml(data.channel || "N/A")}</p>
                    <p class="text-sm text-gray-400">UID: ${escapeHtml(data.uid || "N/A")}</p>
                    <p class="text-sm text-gray-400">Expires After: ${data.expiresAfter === 0 || data.expiresAfter === "0" ? "Never" : (data.expiresAfter !== undefined ? escapeHtml(data.expiresAfter) + " seconds" : "N/A")}</p>
                    <p class="text-sm text-gray-400">Created At: ${data.createdAt ? new Date(parseInt(data.createdAt) * 1000).toLocaleString() : "N/A"}</p>
                </div>
            `;
            showPopup("Stream key queried successfully!");
        } else {
            showPopup(`Error: ${result.message || "Failed to query stream key"}`);
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function destroyMediaGateway() {
    const keyInput = document.getElementById("mg-stream-key").value;
    if (!keyInput) {
        showPopup("Please enter a Stream Key in the ID Management section");
        return;
    }
    
    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Destroying Media Gateway stream key...";
    
    if (!confirm(`Are you sure you want to destroy stream key "${keyInput}"?`)) {
        return;
    }
    
    try {
        refreshCredentials();
        // Media Gateway requires region in the path
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/streamkeys/${encodeURIComponent(keyInput)}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        
        // Handle empty response body (200 OK with empty body or 204 No Content)
        const responseText = await response.text();
        let result = {};
        
        if (responseText && responseText.trim() !== "") {
            try {
                result = JSON.parse(responseText);
                responseEl.textContent = JSON.stringify(result, null, 2);
            } catch (e) {
                responseEl.textContent = responseText;
            }
        } else {
            // Empty response body - success
            responseEl.textContent = `Stream key destroyed successfully (${response.status} ${response.status === 200 ? 'OK' : 'No Content'})`;
        }
        
        // Clear the stream key field
        document.getElementById("mg-stream-key").value = "";
        mediaGatewayStreamKey = null;
        document.getElementById("mg-status").innerHTML = '<p class="text-sm text-gray-400">Stream key destroyed</p>';
        showPopup("Stream key destroyed successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

// ============================================
// MEDIA GATEWAY - FLOW CONFIGURATION TEMPLATES
// ============================================

// Build the stream-template body (shared by Create/Reset, Update and Copy JSON).
// Schema per Agora: settings.transcoding.{video,audio}, settings.jitterBuffer.size
function buildMediaGatewayTemplateBody() {
    const errors = [];
    const settings = { transcoding: {} };

    if (document.getElementById("mg-tmpl-video-enabled").checked) {
        const video = {
            enabled: true,
            codec: document.getElementById("mg-tmpl-video-codec").value || "H.264",
            mode: document.getElementById("mg-tmpl-video-mode").value || "force"
        };
        const width = parseIntOrNull(document.getElementById("mg-tmpl-video-width").value);
        const height = parseIntOrNull(document.getElementById("mg-tmpl-video-height").value);
        const fps = parseIntOrNull(document.getElementById("mg-tmpl-video-fps").value);
        const bitrate = parseIntOrNull(document.getElementById("mg-tmpl-video-bitrate").value);
        if (width !== null) video.width = width;
        if (height !== null) video.height = height;
        if (fps !== null) video.fps = fps;
        if (bitrate !== null) video.bitrate = bitrate;

        if ((width ?? 0) < 0 || (width ?? 0) > 3840 || (height ?? 0) < 0 || (height ?? 0) > 3840) errors.push("Video width/height must be 0-3840");
        if ((fps ?? 0) < 0 || (fps ?? 0) > 60) errors.push("Video fps must be 0-60");
        if ((bitrate ?? 0) < 0 || (bitrate ?? 0) > 20000) errors.push("Video bitrate must be 0-20000 Kbps");

        const simWidth = parseIntOrNull(document.getElementById("mg-tmpl-video-sim-width").value);
        const simHeight = parseIntOrNull(document.getElementById("mg-tmpl-video-sim-height").value);
        if (simWidth !== null || simHeight !== null) {
            const sim = {};
            if (simWidth !== null) sim.width = simWidth;
            if (simHeight !== null) sim.height = simHeight;
            const simFps = parseIntOrNull(document.getElementById("mg-tmpl-video-sim-fps").value);
            const simBitrate = parseIntOrNull(document.getElementById("mg-tmpl-video-sim-bitrate").value);
            if (simFps !== null) sim.fps = simFps;
            if (simBitrate !== null) sim.bitrate = simBitrate;
            if (width && sim.width && sim.width >= width) errors.push("Simulcast width must be less than the main width");
            if (height && sim.height && sim.height >= height) errors.push("Simulcast height must be less than the main height");
            if (fps && sim.fps && sim.fps > fps) errors.push("Simulcast fps must not exceed the main fps");
            if (bitrate && sim.bitrate && sim.bitrate > bitrate) errors.push("Simulcast bitrate must not exceed the main bitrate");
            video.simulcastStream = sim;
        }

        if (document.getElementById("mg-tmpl-super-resolution").checked) {
            const alpha = parseIntOrNull(document.getElementById("mg-tmpl-super-resolution-alpha").value) ?? 128;
            if (alpha < 1 || alpha > 256) errors.push("Super resolution alpha blending must be 1-256");
            video.advancedOptions = { superResolution: { enabled: true, alphaBlending: alpha } };
        }

        settings.transcoding.video = video;
    }

    if (document.getElementById("mg-tmpl-audio-enabled").checked) {
        const audio = {
            enabled: true,
            profile: parseIntOrNull(document.getElementById("mg-tmpl-audio-profile").value) ?? 0
        };
        const audioBitrate = parseIntOrNull(document.getElementById("mg-tmpl-audio-bitrate").value);
        if (audioBitrate !== null) {
            if (audioBitrate < 16 || audioBitrate > 320) errors.push("Audio bitrate must be 16-320 Kbps");
            audio.bitrate = audioBitrate;
        }
        settings.transcoding.audio = audio;
    }

    const jitterSize = parseIntOrNull(document.getElementById("mg-tmpl-jitter-size").value);
    if (jitterSize !== null) {
        if (jitterSize < 0) errors.push("Jitter buffer size must be >= 0");
        settings.jitterBuffer = { size: jitterSize };
    }

    return { body: { settings }, errors };
}

function getMediaGatewayTemplateId() {
    const templateId = document.getElementById("mg-template-id").value.trim();
    if (!templateId) return { templateId: null, error: "Template ID is required (e.g., 720p, 1080p)" };
    if (!/^[A-Za-z0-9_-]{1,33}$/.test(templateId)) {
        return { templateId: null, error: "Template ID must be 1-33 characters: letters, digits, '-' or '_'" };
    }
    return { templateId, error: null };
}

async function sendMediaGatewayTemplate(method, label) {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    refreshCredentials();

    const { templateId, error } = getMediaGatewayTemplateId();
    if (error) {
        showPopup(error);
        return;
    }
    const { body, errors } = buildMediaGatewayTemplateBody();
    if (errors.length) {
        showPopup(errors.join("; "));
        return;
    }

    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = `${label} Media Gateway template...`;

    try {
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/stream-templates/${encodeURIComponent(templateId)}`, {
            method,
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body),
        });

        await ensureOk(response);
        const result = await readResponseBody(response);
        responseEl.textContent = result === null ? `${response.status} OK` : (typeof result === "string" ? result : JSON.stringify(result, null, 2));
        showPopup(method === "PATCH"
            ? "Template updated! Changes apply after the stream is re-pushed (wait ~3 minutes)."
            : "Template created/reset successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function createMediaGatewayTemplate() {
    await sendMediaGatewayTemplate("PUT", "Creating/Resetting");
}

// Update is not field-level: the whole video/audio objects from the form are sent
async function updateMediaGatewayTemplate() {
    await sendMediaGatewayTemplate("PATCH", "Updating");
}

async function deleteMediaGatewayTemplate() {
    const templateId = document.getElementById("mg-template-id").value;
    if (!templateId) {
        showPopup("Template ID is required");
        return;
    }
    
    if (!confirm(`Are you sure you want to delete template "${templateId}"?`)) {
        return;
    }
    
    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Deleting Media Gateway template...";
    
    try {
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/stream-templates/${encodeURIComponent(templateId)}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        
        // Handle empty response body (200 OK with empty body or 204 No Content)
        const responseText = await response.text();
        let result = {};
        
        if (responseText && responseText.trim() !== "") {
            try {
                result = JSON.parse(responseText);
                responseEl.textContent = JSON.stringify(result, null, 2);
            } catch (e) {
                responseEl.textContent = responseText;
            }
        } else {
            // Empty response body - success
            responseEl.textContent = `Template deleted successfully (${response.status} ${response.status === 200 ? 'OK' : 'No Content'})`;
        }
        
        showPopup("Template deleted successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function setGlobalMediaGatewayTemplate() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    refreshCredentials();

    const { templateId, error } = getMediaGatewayTemplateId();
    if (error) {
        showPopup(error);
        return;
    }

    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Setting global Media Gateway template...";

    try {
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/appconfig`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify({ settings: { defaultStreamTemplate: templateId } }),
        });

        await ensureOk(response);
        const result = await readResponseBody(response);
        responseEl.textContent = result === null ? `${response.status} OK` : (typeof result === "string" ? result : JSON.stringify(result, null, 2));
        showPopup(`Template "${templateId}" set as the global default!`);
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

// ============================================
// MEDIA GATEWAY - ONLINE STREAMS
// ============================================

function getMediaGatewaySid() {
    const sid = document.getElementById("mg-stream-id").value.trim();
    if (!sid) showPopup("Stream session ID (sid) is required. Use Query Streaming List to find it.");
    return sid;
}

function renderMediaGatewayStream(stream) {
    return `
        <div class="modern-panel p-2">
            <p class="font-semibold">SID: ${escapeHtml(stream.sid)}</p>
            <p class="text-sm text-gray-400">Channel: ${escapeHtml(stream.channel || "N/A")} | UID: ${escapeHtml(stream.uid || "N/A")}</p>
            <p class="text-sm text-gray-400">Status: ${escapeHtml(stream.status || "N/A")}${stream.beginAt ? ` | Since: ${escapeHtml(stream.beginAt)}` : ""}</p>
            ${stream.bitrate !== undefined ? `<p class="text-sm text-gray-400">Bitrate: ${escapeHtml(stream.bitrate)} Kbps</p>` : ""}
            ${stream.video ? `<p class="text-sm text-gray-400">Video: ${escapeHtml(stream.video.width)}x${escapeHtml(stream.video.height)} @ ${escapeHtml(stream.video.fps)} fps</p>` : ""}
            ${stream.audio ? `<p class="text-sm text-gray-400">Audio: ${escapeHtml(stream.audio.channels)} ch @ ${escapeHtml(stream.audio.sampleRate)} Hz</p>` : ""}
            <button onclick="document.getElementById('mg-stream-id').value='${escapeHtml(stream.sid)}'; showPopup('Stream SID set!')" class="modern-btn modern-btn-secondary mt-2 text-xs">Use This SID</button>
        </div>
    `;
}

async function queryStreamingList() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    refreshCredentials();

    const channel = document.getElementById("mg-stream-channel").value.trim();
    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Querying online streams...";

    try {
        const qs = channel ? `?channel=${encodeURIComponent(channel)}` : "";
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/online-streams${qs}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);

        const streams = Array.isArray(result.data) ? result.data : [];
        if (streams.length > 0) {
            document.getElementById("mg-status").innerHTML = `
                <div class="space-y-2">
                    <p class="text-sm font-semibold">Found ${streams.length} online stream(s)</p>
                    ${streams.map(renderMediaGatewayStream).join("")}
                </div>
            `;
            showPopup(`Found ${streams.length} stream(s)`);
        } else {
            document.getElementById("mg-status").innerHTML = '<p class="text-sm text-gray-400">No online streams found</p>';
            showPopup("No online streams found");
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function queryStreamingInformation() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    refreshCredentials();

    const sid = getMediaGatewaySid();
    if (!sid) return;

    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Querying stream information...";

    try {
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/online-streams/${encodeURIComponent(sid)}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);

        if (result.data) {
            document.getElementById("mg-status").innerHTML = renderMediaGatewayStream({ sid, ...result.data });
            showPopup("Stream information retrieved!");
        } else {
            showPopup(result.message || "No stream data returned");
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function forceDisconnectStream() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    refreshCredentials();

    const sid = getMediaGatewaySid();
    if (!sid) return;

    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Force disconnecting stream...";

    try {
        const response = await proxyFetch(`https://api.agora.io/${region}/v1/projects/${appid}/rtls/ingress/online-streams/${encodeURIComponent(sid)}`, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);
        const result = await readResponseBody(response);
        responseEl.textContent = result === null ? `${response.status} OK` : (typeof result === "string" ? result : JSON.stringify(result, null, 2));
        showPopup("Disconnect sent. The encoder may reconnect while its stream key is still valid; delete the key first to prevent that.");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function muteUnmuteStream() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    refreshCredentials();

    const sid = getMediaGatewaySid();
    if (!sid) return;

    const audioMuted = document.getElementById("mg-mute-audio").checked;
    const videoMuted = document.getElementById("mg-mute-video").checked;

    const responseEl = document.getElementById("mg-response");
    responseEl.textContent = "Updating stream mute state...";

    // Both fields are required; false = unmute
    const body = { settings: { videoMuted, audioMuted } };

    try {
        // Per Agora docs this endpoint is served from api.sd-rtn.com
        const response = await proxyFetch(`https://api.sd-rtn.com/${region}/v1/projects/${appid}/rtls/ingress/online-streams/${encodeURIComponent(sid)}/mute`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body),
        });

        await ensureOk(response);
        const result = await readResponseBody(response);
        responseEl.textContent = result === null ? `${response.status} OK` : (typeof result === "string" ? result : JSON.stringify(result, null, 2));
        showPopup(`Mute state sent: audio ${audioMuted ? "muted" : "unmuted"}, video ${videoMuted ? "muted" : "unmuted"} (takes effect in ~1s)`);
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

// ============================================
// CLOUD TRANSCODING
// ============================================

let transcodingBuilderToken = null;
let audioInputCounter = 0;
let videoInputCounter = 0;
let outputCounter = 0;
let watermarkCounter = 0;

// Initialize with one audio, one video input, and one output on page load
document.addEventListener('DOMContentLoaded', function() {
    addAudioInput();
    addVideoInput();
    addOutput();
});

function addAudioInput() {
    const container = document.getElementById('ct-audio-inputs-container');
    // Count existing audio inputs to determine the number
    const existingInputs = container.querySelectorAll('[id^="audio-input-"]');
    const inputNumber = existingInputs.length + 1; // 1-based number for display
    const inputId = `audio-input-${audioInputCounter++}`; // Still use counter for unique ID
    
    const inputDiv = document.createElement('div');
    inputDiv.id = inputId;
    inputDiv.className = 'border border-gray-700 rounded p-3 mb-2';
    inputDiv.innerHTML = `
        <div class="flex justify-between items-center mb-2">
            <label class="text-sm font-semibold">Audio Input ${inputNumber}</label>
            <button onclick="removeAudioInput('${inputId}')" class="modern-btn modern-btn-danger text-xs">Remove</button>
        </div>
        <select class="audio-input-type mb-2" onchange="toggleAudioInputType('${inputId}', this.value)" data-tooltip="Select the audio input source type: RTC Stream (from Agora RTC channel) or CDN Stream (from external URL)">
            <option value="rtc">RTC Stream</option>
            <option value="cdn">CDN Stream</option>
        </select>
        <div class="audio-rtc-fields">
            <input type="text" class="audio-channel" placeholder="RTC Channel (same as host)" value="testChannel" data-tooltip="Channel where your host is publishing. Must match Host Join channel above." />
            <input type="number" class="audio-uid" placeholder="Publisher UID (e.g. 1001)" value="${1001 + existingInputs.length}" data-tooltip="UID of the user whose audio to pull (your Host Join UID, e.g. 1001). This is NOT the transcoder's join UID." />
            <div class="flex gap-2">
                <input type="text" class="audio-token flex-1" placeholder="Input token (Generate uses uid 0)" data-tooltip="Token for the transcoder to join the input channel. Generate here (uid 0) — do not reuse your Host Join token for uid 1001." />
                <button type="button" onclick="generateTokenForAudioInput('${inputId}')" class="modern-btn modern-btn-secondary" data-tooltip="Build input rtcToken with uid 0 (Agora requirement). Lets transcoder join and subscribe to rtcUid above.">Generate (uid 0)</button>
            </div>
        </div>
        <div class="audio-cdn-fields" style="display: none;">
            <input type="text" class="audio-stream-url" placeholder="CDN Stream URL" data-tooltip="The URL of the CDN audio source stream" />
            <input type="number" class="audio-volume" placeholder="Volume (0-200)" value="100" min="0" max="200" data-tooltip="The volume of the audio source stream. Range: 0-200. Default: 100 (original volume)" />
            <input type="number" class="audio-repeat" placeholder="Repeat (n: play n times, -1: loop, 1: once)" value="1" data-tooltip="Number of times to play the media stream. 1 = play once, -1 = loop infinitely, n = play n times. Cannot be 0." />
        </div>
    `;
    container.appendChild(inputDiv);
    // Re-initialize tooltips for the new element
    setTimeout(setupTooltips, 50);
}

function removeAudioInput(inputId) {
    document.getElementById(inputId).remove();
}

function toggleAudioInputType(inputId, type) {
    const inputDiv = document.getElementById(inputId);
    const rtcFields = inputDiv.querySelector('.audio-rtc-fields');
    const cdnFields = inputDiv.querySelector('.audio-cdn-fields');
    
    if (type === 'rtc') {
        rtcFields.style.display = 'block';
        cdnFields.style.display = 'none';
    } else {
        rtcFields.style.display = 'none';
        cdnFields.style.display = 'block';
    }
}

function addVideoInput() {
    const container = document.getElementById('ct-video-inputs-container');
    // Count existing video inputs to determine position and number
    const existingInputs = container.querySelectorAll('[id^="video-input-"]');
    const inputIndex = existingInputs.length; // 0-based index for the new input
    const inputNumber = existingInputs.length + 1; // 1-based number for display
    const inputId = `video-input-${videoInputCounter++}`; // Still use counter for unique ID
    
    // Get dimensions from first input if available, otherwise use defaults
    let width = 640;
    let height = 360;
    if (existingInputs.length > 0) {
        const firstInput = existingInputs[0];
        const firstWidth = firstInput.querySelector('.video-width');
        const firstHeight = firstInput.querySelector('.video-height');
        if (firstWidth && firstWidth.value) {
            width = parseInt(firstWidth.value) || 640;
        }
        if (firstHeight && firstHeight.value) {
            height = parseInt(firstHeight.value) || 360;
        }
    }
    
    // Calculate position based on 2x2 grid layout
    // Input 1 (index 0): top left (0, 0)
    // Input 2 (index 1): top right (next to input 1)
    // Input 3 (index 2): bottom left (below input 1)
    // Input 4 (index 3): bottom right
    // Input 5+: default to (0, 0) - user can manually adjust
    let x = 0;
    let y = 0;
    
    if (inputIndex === 0) {
        // First input: top left
        x = 0;
        y = 0;
    } else if (inputIndex === 1) {
        // Second input: top right (next to first input)
        x = width;
        y = 0;
    } else if (inputIndex === 2) {
        // Third input: bottom left (below first input)
        x = 0;
        y = height;
    } else if (inputIndex === 3) {
        // Fourth input: bottom right
        x = width;
        y = height;
    }
    // For inputIndex >= 4, keep default (0, 0)
    
    const inputDiv = document.createElement('div');
    inputDiv.id = inputId;
    inputDiv.className = 'border border-gray-700 rounded p-3 mb-2';
    inputDiv.innerHTML = `
        <div class="flex justify-between items-center mb-2">
            <label class="text-sm font-semibold">Video Input ${inputNumber}</label>
            <button onclick="removeVideoInput('${inputId}')" class="modern-btn modern-btn-danger text-xs">Remove</button>
        </div>
        <select class="video-input-type mb-2" onchange="toggleVideoInputType('${inputId}', this.value)" data-tooltip="Select the video input source type: RTC Stream (from Agora RTC channel) or CDN Stream (from external URL)">
            <option value="rtc">RTC Stream</option>
            <option value="cdn">CDN Stream</option>
        </select>
        <div class="video-rtc-fields">
            <input type="text" class="video-channel" placeholder="RTC Channel (same as host)" value="testChannel" data-tooltip="Channel where your host is publishing. Must match Host Join channel above." />
            <input type="number" class="video-uid" placeholder="Publisher UID (e.g. 1001)" value="${1001 + existingInputs.length}" data-tooltip="UID of the user whose video to pull (your Host Join UID, e.g. 1001). This is NOT the transcoder's join UID." />
            <div class="flex gap-2">
                <input type="text" class="video-token flex-1" placeholder="Input token (Generate uses uid 0)" data-tooltip="Token for the transcoder to join the input channel. Generate here (uid 0) — do not reuse your Host Join token for uid 1001." />
                <button type="button" onclick="generateTokenForVideoInput('${inputId}')" class="modern-btn modern-btn-secondary" data-tooltip="Build input rtcToken with uid 0 (Agora requirement). Lets transcoder join and subscribe to rtcUid above.">Generate (uid 0)</button>
            </div>
            <input type="text" class="video-placeholder-url" placeholder="Placeholder Image URL (optional)" data-tooltip="URL of the placeholder image displayed when the user is offline. Falls back to the global default placeholder if empty." />
        </div>
        <div class="video-cdn-fields" style="display: none;">
            <input type="text" class="video-stream-url" placeholder="CDN Stream URL" data-tooltip="The URL of the CDN video source stream" />
            <input type="number" class="video-repeat" placeholder="Repeat (n: play n times, -1: loop, 1: once)" value="1" data-tooltip="Number of times to play the media stream. 1 = play once, -1 = loop infinitely, n = play n times. Cannot be 0." />
        </div>
        <div class="grid grid-cols-2 gap-2 mt-2">
            <input type="number" class="video-x" placeholder="X" value="${x}" min="0" max="1920" data-tooltip="The x coordinate of the video on the canvas (px). Horizontal displacement of the upper left corner relative to the origin (top-left of canvas)" />
            <input type="number" class="video-y" placeholder="Y" value="${y}" min="0" max="1920" data-tooltip="The y coordinate of the video on the canvas (px). Vertical displacement of the upper left corner relative to the origin (top-left of canvas)" />
            <input type="number" class="video-width" placeholder="Width" value="${width}" min="120" max="1920" data-tooltip="The width of the video region on the canvas (px). Range: 120-1920" />
            <input type="number" class="video-height" placeholder="Height" value="${height}" min="120" max="1920" data-tooltip="The height of the video region on the canvas (px). Range: 120-1920" />
            <input type="number" class="video-z-order" placeholder="Z-Order" value="2" min="0" max="100" data-tooltip="The layer order of the video on the canvas. 0 is the bottom layer and 100 the top layer. Range: 0-100" />
        </div>
    `;
    container.appendChild(inputDiv);
    // Re-initialize tooltips for the new element
    setTimeout(setupTooltips, 50);
}

function removeVideoInput(inputId) {
    document.getElementById(inputId).remove();
}

function addOutput() {
    const container = document.getElementById('ct-outputs-container');
    // Count existing outputs to determine the number
    const existingOutputs = container.querySelectorAll('[id^="output-"]');
    const outputNumber = existingOutputs.length + 1; // 1-based number for display
    const outputId = `output-${outputCounter++}`; // Still use counter for unique ID
    
    const outputDiv = document.createElement('div');
    outputDiv.id = outputId;
    outputDiv.className = 'border border-gray-700 rounded p-3 mb-2';
    outputDiv.innerHTML = `
        <div class="flex justify-between items-center mb-2">
            <label class="text-sm font-semibold">Output ${outputNumber}</label>
            <button onclick="removeOutput('${outputId}')" class="modern-btn modern-btn-danger text-xs">Remove</button>
        </div>
        <select class="output-type mb-2" onchange="toggleOutputType('${outputId}', this.value)" data-tooltip="Select the output destination type: RTC Channel (publish to Agora RTC channel) or CDN Stream (push to external CDN URL)">
            <option value="rtc">RTC Channel</option>
            <option value="cdn">CDN Stream</option>
        </select>
        <div class="output-rtc-fields">
            <input type="text" class="output-channel" placeholder="Output RTC Channel" value="testChannel" data-tooltip="Channel where the transcoded stream will be published (can differ from input channel)." />
            <input type="number" class="output-uid" placeholder="Transcoder publish UID" value="${999 + existingOutputs.length}" data-tooltip="UID the transcoder uses when publishing the output stream. Must differ from input publisher UID (e.g. 1001). Generate token for THIS uid." />
            <div class="flex gap-2">
                <input type="text" class="output-token flex-1" placeholder="Output token (for publish UID above)" data-tooltip="Token for the output channel. Generate uses the output rtcUid above — not uid 0." />
                <button onclick="generateTokenForOutput('${outputId}')" class="modern-btn modern-btn-secondary" data-tooltip="Generate token for this output's rtcUid (transcoder publishes as that UID)">Generate</button>
            </div>
        </div>
        <div class="output-cdn-fields" style="display: none;">
            <input type="text" class="output-stream-url" placeholder="CDN Stream URL(s), comma-separated (required)" data-tooltip="1-10 CDN streaming addresses (comma or space separated) where the transcoded stream will be pushed. Sent as the streamUrl array" />
        </div>
        <h4 class="text-sm font-semibold mt-3 mb-2">Audio Options</h4>
        <label class="text-sm text-gray-400">Audio Profile:</label>
        <select class="output-audio-profile" data-tooltip="Audio properties of the transcoded output. Select the profile that best matches your use case">
            <option value="AUDIO_PROFILE_DEFAULT">Default (48kHz, mono, 64kbps)</option>
            <option value="AUDIO_PROFILE_SPEECH_STANDARD">Speech Standard (32kHz, mono, 18kbps)</option>
            <option value="AUDIO_PROFILE_MUSIC_STANDARD">Music Standard (48kHz, mono, 64kbps)</option>
            <option value="AUDIO_PROFILE_MUSIC_STANDARD_STEREO">Music Standard Stereo (48kHz, stereo, 80kbps)</option>
            <option value="AUDIO_PROFILE_MUSIC_HIGH_QUALITY">Music High Quality (48kHz, mono, 96kbps)</option>
            <option value="AUDIO_PROFILE_MUSIC_HIGH_QUALITY_STEREO">Music High Quality Stereo (48kHz, stereo, 128kbps)</option>
        </select>
        <h4 class="text-sm font-semibold mt-3 mb-2">Video Options</h4>
        <div class="grid grid-cols-2 gap-2">
            <input type="number" class="output-video-width" placeholder="Video Width" value="1280" min="120" max="1920" data-tooltip="The width of the transcoded output video in pixels. Range: 120-1920" />
            <input type="number" class="output-video-height" placeholder="Video Height" value="720" min="120" max="1920" data-tooltip="The height of the transcoded output video in pixels. Range: 120-1920" />
        </div>
        <input type="number" class="output-video-bitrate" placeholder="Video Bitrate (kbps)" value="2200" min="1" max="10000" data-tooltip="The bitrate of the transcoded output video in kilobits per second. Range: 1-10000" />
        <input type="number" class="output-video-fps" placeholder="Video FPS" value="30" min="1" max="30" data-tooltip="The frame rate (frames per second) of the transcoded output video. Range: 1-30. Default: 15" />
        <label class="text-sm text-gray-400">Video Codec:</label>
        <select class="output-video-codec" data-tooltip="The codec used to transcode the output video. H264 is standard, VP8 is alternative">
            <option value="H264">H264</option>
            <option value="H265">H265</option>
            <option value="VP8">VP8 (RTC outputs only)</option>
        </select>
        <label class="text-sm text-gray-400">Video Mode (optional, RAW for no transcoding):</label>
        <select class="output-video-mode" data-tooltip="Set to RAW to output video without transcoding (encoding format unchanged). In RAW mode, only 1 video input is allowed">
            <option value="">None (transcode)</option>
            <option value="RAW">RAW (no transcoding)</option>
        </select>
        <label class="flex items-center gap-2 mt-2">
            <input type="checkbox" class="output-low-bitrate-hq" />
            <span class="text-sm">Low bitrate, high quality</span>
        </label>
    `;
    container.appendChild(outputDiv);
    // Re-initialize tooltips for the new element
    setTimeout(setupTooltips, 50);
}

function removeOutput(outputId) {
    document.getElementById(outputId).remove();
}

function toggleOutputType(outputId, type) {
    const outputDiv = document.getElementById(outputId);
    const rtcFields = outputDiv.querySelector('.output-rtc-fields');
    const cdnFields = outputDiv.querySelector('.output-cdn-fields');
    
    if (type === 'rtc') {
        rtcFields.style.display = 'block';
        cdnFields.style.display = 'none';
    } else {
        rtcFields.style.display = 'none';
        cdnFields.style.display = 'block';
    }
}

// Generate RTC token helper function
async function generateRtcToken(channel, uid, role = RtcRole.PUBLISHER) {
    if (!appid || appid.trim() === "") {
        throw new Error("App ID is required. Please set API credentials first.");
    }
    if (!appCertificate || appCertificate.trim() === "") {
        throw new Error("App Certificate is required for token generation. Please set it in API Credentials.");
    }
    
    const TOKEN_EXPIRE = 1800; // 30 minutes in seconds
    const PRIVILEGE_EXPIRE = 1800; // 30 minutes in seconds
    
    const token = await RtcTokenBuilder.buildTokenWithUid(
        appid,
        appCertificate,
        channel,
        uid,
        role,
        TOKEN_EXPIRE,
        PRIVILEGE_EXPIRE
    );
    
    return token;
}

async function generateRtcInputToken(channel) {
    return generateRtcToken(channel, 0, RtcRole.SUBSCRIBER);
}

async function generateTokenForOutput(outputId) {
    const outputDiv = document.getElementById(outputId);
    const channelInput = outputDiv.querySelector('.output-channel');
    const uidInput = outputDiv.querySelector('.output-uid');
    const tokenInput = outputDiv.querySelector('.output-token');
    
    if (!channelInput || !channelInput.value) {
        showPopup("Please enter a channel name first");
        return;
    }
    
    const channel = channelInput.value;
    const uid = parseInt(uidInput.value) || 999;
    
    try {
        const token = await generateRtcToken(channel, uid);
        if (tokenInput) {
            tokenInput.value = token;
            showPopup("Token generated successfully!");
        }
    } catch (error) {
        showPopup(`Error generating token: ${error.message}`);
    }
}

async function generateTokenForAudioInput(inputId) {
    const inputDiv = document.getElementById(inputId);
    const channelInput = inputDiv.querySelector('.audio-channel');
    const tokenInput = inputDiv.querySelector('.audio-token');
    
    if (!channelInput || !channelInput.value) {
        showPopup("Please enter a channel name first");
        return;
    }
    
    try {
        const token = await generateRtcInputToken(channelInput.value);
        if (tokenInput) {
            tokenInput.value = token;
            showPopup("Input token generated (uid 0 — for transcoder join, not your host uid)");
        }
    } catch (error) {
        showPopup(`Error generating token: ${error.message}`);
    }
}

async function generateTokenForVideoInput(inputId) {
    const inputDiv = document.getElementById(inputId);
    const channelInput = inputDiv.querySelector('.video-channel');
    const tokenInput = inputDiv.querySelector('.video-token');
    
    if (!channelInput || !channelInput.value) {
        showPopup("Please enter a channel name first");
        return;
    }
    
    try {
        const token = await generateRtcInputToken(channelInput.value);
        if (tokenInput) {
            tokenInput.value = token;
            showPopup("Input token generated (uid 0 — for transcoder join, not your host uid)");
        }
    } catch (error) {
        showPopup(`Error generating token: ${error.message}`);
    }
}

function toggleVideoInputType(inputId, type) {
    const inputDiv = document.getElementById(inputId);
    const rtcFields = inputDiv.querySelector('.video-rtc-fields');
    const cdnFields = inputDiv.querySelector('.video-cdn-fields');
    
    if (type === 'rtc') {
        rtcFields.style.display = 'block';
        cdnFields.style.display = 'none';
    } else {
        rtcFields.style.display = 'none';
        cdnFields.style.display = 'block';
    }
}

function addWatermark() {
    const container = document.getElementById('ct-watermarks-container');
    // Count existing watermarks to determine the number
    const existingWatermarks = container.querySelectorAll('[id^="watermark-"]');
    const watermarkNumber = existingWatermarks.length + 1; // 1-based number for display
    const watermarkId = `watermark-${watermarkCounter++}`; // Still use counter for unique ID
    
    const watermarkDiv = document.createElement('div');
    watermarkDiv.id = watermarkId;
    watermarkDiv.className = 'border border-gray-700 rounded p-3 mb-2';
    watermarkDiv.innerHTML = `
        <div class="flex justify-between items-center mb-2">
            <label class="text-sm font-semibold">Watermark ${watermarkNumber}</label>
            <button onclick="removeWatermark('${watermarkId}')" class="modern-btn modern-btn-danger text-xs">Remove</button>
        </div>
        <input type="text" class="watermark-image-url" placeholder="Watermark Image URL (required, jpg/png)" data-tooltip="The URL of the watermark image. Must be a valid URL with jpg or png suffix" />
        <div class="grid grid-cols-2 gap-2 mt-2">
            <input type="number" class="watermark-x" placeholder="X" value="0" min="0" max="1920" data-tooltip="The x coordinate of the watermark on the canvas (px). Horizontal displacement of the upper left corner relative to the origin" />
            <input type="number" class="watermark-y" placeholder="Y" value="0" min="0" max="1920" data-tooltip="The y coordinate of the watermark on the canvas (px). Vertical displacement of the upper left corner relative to the origin" />
            <input type="number" class="watermark-width" placeholder="Width" value="120" min="120" max="1920" data-tooltip="The width of the watermark in pixels. Range: 120-1920" />
            <input type="number" class="watermark-height" placeholder="Height" value="120" min="120" max="1920" data-tooltip="The height of the watermark in pixels. Range: 120-1920" />
            <input type="number" class="watermark-z-order" placeholder="Z-Order" value="50" min="0" max="100" data-tooltip="The layer order of the watermark. 0 represents the bottom layer. 100 represents the top layer. Range: 0-100" />
        </div>
        <label class="text-sm text-gray-400 mt-2">Fill Mode:</label>
        <select class="watermark-fill-mode" data-tooltip="Watermark fill mode. FILL: Scale and crop in center maintaining aspect ratio. FIT: Scale to fill display maintaining aspect ratio">
            <option value="FILL">FILL</option>
            <option value="FIT">FIT</option>
        </select>
    `;
    container.appendChild(watermarkDiv);
    // Re-initialize tooltips for the new element
    setTimeout(setupTooltips, 50);
}

function removeWatermark(watermarkId) {
    document.getElementById(watermarkId).remove();
}

function collectWatermarks() {
    const container = document.getElementById('ct-watermarks-container');
    const watermarkDivs = container.querySelectorAll('[id^="watermark-"]');
    const watermarks = [];
    
    watermarkDivs.forEach(div => {
        const imageUrl = div.querySelector('.watermark-image-url').value;
        const x = parseIntOrNull(div.querySelector('.watermark-x').value) ?? 0;
        const y = parseIntOrNull(div.querySelector('.watermark-y').value) ?? 0;
        const width = parseIntOrNull(div.querySelector('.watermark-width').value) ?? 120;
        const height = parseIntOrNull(div.querySelector('.watermark-height').value) ?? 120;
        const zOrder = parseIntOrNull(div.querySelector('.watermark-z-order').value) ?? 50;
        const fillMode = div.querySelector('.watermark-fill-mode').value || "FILL";
        
        if (imageUrl) {
            watermarks.push({
                imageUrl: imageUrl,
                region: { x, y, width, height, zOrder },
                fillMode: fillMode
            });
        }
    });
    
    return watermarks;
}

function collectAudioInputs() {
    const container = document.getElementById('ct-audio-inputs-container');
    const audioInputDivs = container.querySelectorAll('[id^="audio-input-"]');
    const audioInputs = [];
    
    audioInputDivs.forEach(div => {
        const type = div.querySelector('.audio-input-type').value;
        
        if (type === 'rtc') {
            const channel = div.querySelector('.audio-channel').value;
            const uid = parseInt(div.querySelector('.audio-uid').value);
            const token = div.querySelector('.audio-token').value;
            
            // Validate: channel must exist, UID must be a valid number and not 0
            if (channel && !isNaN(uid) && uid !== 0) {
                const rtcInput = {
                    rtc: {
                        rtcChannel: channel,
                        rtcUid: uid,
                        rtcToken: token || ""  // Always include rtcToken, even if empty
                    }
                };
                audioInputs.push(rtcInput);
            }
        } else {
            const streamUrl = div.querySelector('.audio-stream-url').value;
            const volume = parseIntOrNull(div.querySelector('.audio-volume').value) ?? 100;
            const repeat = parseIntOrNull(div.querySelector('.audio-repeat').value) ?? 1;
            
            if (streamUrl) {
                audioInputs.push({
                    streamUrl: streamUrl,
                    volume: volume,
                    repeat: repeat
                });
            }
        }
    });
    
    return audioInputs;
}

function collectVideoInputs() {
    const container = document.getElementById('ct-video-inputs-container');
    const videoInputDivs = container.querySelectorAll('[id^="video-input-"]');
    const videoInputs = [];
    const defaultPlaceholderUrl = document.getElementById('ct-placeholder-image')?.value?.trim() || '';
    
    videoInputDivs.forEach(div => {
        const type = div.querySelector('.video-input-type').value;
        const x = parseIntOrNull(div.querySelector('.video-x').value) ?? 0;
        const y = parseIntOrNull(div.querySelector('.video-y').value) ?? 0;
        const width = parseIntOrNull(div.querySelector('.video-width').value) ?? 640;
        const height = parseIntOrNull(div.querySelector('.video-height').value) ?? 360;
        const zOrder = parseIntOrNull(div.querySelector('.video-z-order').value) ?? 2;
        
        if (type === 'rtc') {
            const channel = div.querySelector('.video-channel').value;
            const uid = parseInt(div.querySelector('.video-uid').value);
            const token = div.querySelector('.video-token').value;
            const placeholderUrl = div.querySelector('.video-placeholder-url').value.trim() || defaultPlaceholderUrl;
            
            // Validate: channel must exist, UID must be a valid number and not 0
            if (channel && !isNaN(uid) && uid !== 0) {
                const videoInput = {
                    rtc: {
                        rtcChannel: channel,
                        rtcUid: uid,
                        rtcToken: token || ""  // Always include rtcToken, even if empty
                    },
                    region: { x, y, width, height, zOrder }
                };
                if (placeholderUrl) videoInput.placeholderImageUrl = placeholderUrl;
                videoInputs.push(videoInput);
            }
        } else {
            const streamUrl = div.querySelector('.video-stream-url').value;
            const repeat = parseIntOrNull(div.querySelector('.video-repeat').value) ?? 1;
            
            if (streamUrl) {
                videoInputs.push({
                    streamUrl: streamUrl,
                    repeat: repeat,
                    region: { x, y, width, height, zOrder }
                });
            }
        }
    });
    
    return videoInputs;
}

function validateCloudTranscodingConfig({ audioInputs, videoInputs, outputs, streamProcessMode }) {
    if (!outputs || outputs.length === 0) {
        return "At least one output is required";
    }

    // Output-mix validation disabled for API experimentation (multi-RTC resolutions, RTC+CDN, etc.).
    // Re-enable after confirming what Agora actually supports vs rejects at runtime.
    // const hasRtcOutput = outputs.some(output => output.rtc);
    // const hasCdnOutput = outputs.some(output => output.streamUrl);
    // if (hasRtcOutput && hasCdnOutput) {
    //     return "Do not mix RTC and CDN outputs in one task. The API may accept the task but only one destination usually works — use two tasks (same inputs, one RTC-only and one CDN-only).";
    // }
    // if (hasRtcOutput) {
    //     const rtcOutputChannels = outputs
    //         .filter(output => output.rtc)
    //         .map(output => output.rtc.rtcChannel);
    //     if (new Set(rtcOutputChannels).size > 1) {
    //         return "RTC outputs in one task must target the same rtcChannel. Use a second task for another RTC channel.";
    //     }
    // }

    const rtcInputChannels = [
        ...audioInputs.filter(input => input.rtc).map(input => input.rtc.rtcChannel),
        ...videoInputs.filter(input => input.rtc).map(input => input.rtc.rtcChannel)
    ];
    if (rtcInputChannels.length > 0 && new Set(rtcInputChannels).size > 1) {
        return "All RTC audio and video inputs must use the same rtcChannel.";
    }

    const effectiveMode = streamProcessMode && streamProcessMode !== "mix" ? streamProcessMode : null;
    if (effectiveMode === "heterogeneous-single" || effectiveMode === "single") {
        if (audioInputs.length > 1) {
            return `In ${effectiveMode} mode, audioInputs may contain at most one item.`;
        }
        if (videoInputs.length > 1) {
            return `In ${effectiveMode} mode, videoInputs may contain at most one item.`;
        }
    }

    const hasRawOutput = outputs.some(
        output => output.videoOption && output.videoOption.mode === "RAW"
    );
    if (hasRawOutput && videoInputs.length !== 1) {
        return "When any output uses video mode RAW, exactly one video input is required.";
    }

    // Documented value ranges
    const outOf = (v, min, max) => typeof v === "number" && (v < min || v > max);
    for (const input of videoInputs) {
        const r = input.region || {};
        if (outOf(r.x, 0, 1920) || outOf(r.y, 0, 1920) || outOf(r.width, 1, 1920) || outOf(r.height, 1, 1920)) {
            return "Video input region x/y/width/height must be within 0-1920.";
        }
        if (outOf(r.zOrder, 0, 100)) return "Video input zOrder must be 0-100.";
    }
    for (const input of audioInputs) {
        if (outOf(input.volume, 0, 200)) return "Audio input volume must be 0-200.";
    }
    for (const output of outputs) {
        const v = output.videoOption || {};
        if (outOf(v.width, 1, 1920) || outOf(v.height, 1, 1920)) return "Output video width/height must be at most 1920 (max 1920x1080).";
        if (outOf(v.fps, 1, 30)) return "Output video fps must be 1-30.";
        if (outOf(v.bitrate, 1, 10000)) return "Output video bitrate must be 1-10000 Kbps.";
        if (output.streamUrl && v.codec === "VP8") return "VP8 is only supported for RTC outputs; use H264 or H265 for CDN outputs.";
    }

    return null;
}

function collectOutputs() {
    const container = document.getElementById('ct-outputs-container');
    const outputDivs = container.querySelectorAll('[id^="output-"]');
    const outputs = [];
    
    outputDivs.forEach(div => {
        const type = div.querySelector('.output-type').value;
        const audioProfile = div.querySelector('.output-audio-profile').value || "AUDIO_PROFILE_DEFAULT";
        const videoWidth = parseInt(div.querySelector('.output-video-width').value) || 1280;
        const videoHeight = parseInt(div.querySelector('.output-video-height').value) || 720;
        const videoBitrate = parseInt(div.querySelector('.output-video-bitrate').value) || 2200;
        const videoFps = parseInt(div.querySelector('.output-video-fps').value) || 30;
        const videoCodec = div.querySelector('.output-video-codec').value || "H264";
        const videoMode = div.querySelector('.output-video-mode').value || null;
        const lowBitrateHighQuality = div.querySelector('.output-low-bitrate-hq')?.checked || false;
        
        if (type === 'rtc') {
            const channel = div.querySelector('.output-channel').value;
            const uid = parseInt(div.querySelector('.output-uid').value);
            const token = div.querySelector('.output-token').value;
            
            // Validate: channel must exist, UID must be a valid number and not 0
            if (channel && !isNaN(uid) && uid !== 0) {
                const output = {
                    rtc: {
                        rtcChannel: channel,
                        rtcUid: uid,
                        rtcToken: token || ""  // Always include rtcToken, even if empty
                    },
                    audioOption: {
                        profileType: audioProfile
                    },
                    videoOption: {
                        width: videoWidth,
                        height: videoHeight,
                        bitrate: videoBitrate,
                        codec: videoCodec,
                        fps: videoFps
                    }
                };
                if (videoMode) {
                    output.videoOption.mode = videoMode;
                }
                if (lowBitrateHighQuality) {
                    output.videoOption.lowBitrateHighQuality = true;
                }
                outputs.push(output);
            }
        } else {
            // streamUrl is an array of 1-10 CDN URLs (comma or newline separated in the UI)
            const streamUrls = div.querySelector('.output-stream-url').value
                .split(/[\s,]+/).map(u => u.trim()).filter(Boolean).slice(0, 10);
            
            if (streamUrls.length > 0) {
                const output = {
                    streamUrl: streamUrls,
                    audioOption: {
                        profileType: audioProfile
                    },
                    videoOption: {
                        width: videoWidth,
                        height: videoHeight,
                        bitrate: videoBitrate,
                        codec: videoCodec,
                        fps: videoFps
                    }
                };
                if (videoMode) {
                    output.videoOption.mode = videoMode;
                }
                if (lowBitrateHighQuality) {
                    output.videoOption.lowBitrateHighQuality = true;
                }
                outputs.push(output);
            }
        }
    });
    
    return outputs;
}

// Parse a canvas color given as decimal (e.g. 16777215), #RRGGBB or 0xRRGGBB
function parseCTColor(value) {
    const v = (value || "").trim();
    if (!v) return 0;
    if (/^#|^0x/i.test(v)) {
        const n = parseInt(v.replace(/^#/, "").replace(/^0x/i, ""), 16);
        return isNaN(n) ? 0 : n;
    }
    const n = parseInt(v, 10);
    return isNaN(n) ? 0 : n;
}

// Build the `transcoder` config shared by Acquire, Create, Update and Copy JSON.
// Returns { transcoder, error }.
function buildTranscoderConfig() {
    const audioInputs = collectAudioInputs();
    const videoInputs = collectVideoInputs();
    if (audioInputs.length === 0 && videoInputs.length === 0) {
        return { transcoder: null, error: "At least one audio or video input is required" };
    }

    const streamProcessMode = document.getElementById("ct-stream-mode").value || "mix";
    const outputs = collectOutputs();
    const configValidationError = validateCloudTranscodingConfig({
        audioInputs,
        videoInputs,
        outputs,
        streamProcessMode
    });
    if (configValidationError) {
        return { transcoder: null, error: configValidationError };
    }

    const idleTimeout = parseIntOrNull(document.getElementById("ct-idle-timeout").value) ?? 300;
    const canvasWidth = parseIntOrNull(document.getElementById("ct-canvas-width").value) ?? 1280;
    const canvasHeight = parseIntOrNull(document.getElementById("ct-canvas-height").value) ?? 720;
    const canvasBgImage = document.getElementById("ct-canvas-bg-image").value.trim();
    const canvasFillMode = document.getElementById("ct-canvas-fill-mode").value || "FILL";

    if (idleTimeout < 1 || idleTimeout > 86400) {
        return { transcoder: null, error: "Idle timeout must be 1-86400 seconds" };
    }
    if (canvasWidth < 1 || canvasWidth > 1920 || canvasHeight < 1 || canvasHeight > 1920) {
        return { transcoder: null, error: "Canvas width and height must be 1-1920" };
    }

    const transcoder = { idleTimeout };
    if (streamProcessMode !== "mix") {
        transcoder.streamProcessMode = streamProcessMode;
    }
    if (audioInputs.length > 0) transcoder.audioInputs = audioInputs;
    if (videoInputs.length > 0) transcoder.videoInputs = videoInputs;

    transcoder.canvas = {
        width: canvasWidth,
        height: canvasHeight,
        color: parseCTColor(document.getElementById("ct-canvas-color").value)
    };
    if (canvasBgImage) {
        transcoder.canvas.backgroundImage = canvasBgImage;
        transcoder.canvas.fillMode = canvasFillMode;
    }

    // Field name per Agora docs is `waterMarks` (capital M)
    const waterMarks = collectWatermarks();
    if (waterMarks.length > 0) transcoder.waterMarks = waterMarks;

    transcoder.outputs = outputs;
    return { transcoder, error: null };
}

function cloudTranscoderServices(transcoder) {
    return {
        cloudTranscoder: {
            serviceType: "cloudTranscoderV2",
            config: { transcoder }
        }
    };
}

function getCTBuilderToken() {
    return document.getElementById("ct-builder-token").value.trim() || transcodingBuilderToken;
}

function renderCTInfo(result, fallbackStatus) {
    document.getElementById("ct-info").innerHTML = `
        <div class="modern-panel p-2">
            <p class="font-semibold">Task ID: ${escapeHtml(result.taskId)}</p>
            <p class="text-sm text-gray-400">Status: ${escapeHtml(result.status || fallbackStatus)}</p>
            <p class="text-sm text-gray-400">Created: ${result.createTs ? new Date(result.createTs * 1000).toLocaleString() : "N/A"}</p>
            ${result.sequenceId !== undefined ? `<p class="text-sm text-gray-400">Sequence ID: ${escapeHtml(result.sequenceId)}</p>` : ""}
        </div>
    `;
}

// Next sequenceId to use for Update. Must be strictly greater than the task's current one.
let transcodingSequenceId = 1;
function syncTranscodingSequence(result) {
    const current = Number(result && result.sequenceId);
    if (!isNaN(current) && result.sequenceId !== undefined && result.sequenceId !== null) {
        transcodingSequenceId = Math.max(transcodingSequenceId, current + 1);
    }
}

async function acquireTranscoding() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const { transcoder, error } = buildTranscoderConfig();
    if (error) {
        showPopup(error);
        return;
    }

    // The Instance ID field wins; otherwise generate one. Pattern: ^[A-Za-z0-9_-]+$, max 64 chars.
    const instanceId = document.getElementById("ct-instance-id").value.trim() || `instance_${Date.now()}`;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(instanceId)) {
        showPopup("Instance ID may only contain letters, digits, '-' and '_' (max 64 characters)");
        return;
    }

    const responseEl = document.getElementById("ct-response");
    responseEl.textContent = "Acquiring builder token...";

    const body = {
        instanceId: instanceId,
        services: cloudTranscoderServices(transcoder)
    };

    try {
        const response = await proxyFetch(`https://api.sd-rtn.com/v1/projects/${appid}/rtsc/cloud-transcoder/builderTokens`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body)
        });

        await ensureOk(response);
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);

        if (result.tokenName) {
            transcodingBuilderToken = result.tokenName;
            transcodingInstanceId = instanceId;
            document.getElementById("ct-builder-token").value = result.tokenName;
            document.getElementById("ct-instance-id").value = instanceId;
            showPopup("Builder token acquired! Create the task within 2 seconds (token valid up to 5 minutes).");
        } else {
            showPopup(`Error: ${result.message || "Failed to acquire builder token"}`);
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function createTranscoding() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const builderToken = getCTBuilderToken();
    if (!builderToken) {
        showPopup("Builder Token is required. Please click 'Acquire' first to get a builder token.");
        return;
    }

    const { transcoder, error } = buildTranscoderConfig();
    if (error) {
        showPopup(error);
        return;
    }

    const responseEl = document.getElementById("ct-response");
    responseEl.textContent = "Creating transcoding task...";

    // Create does NOT include instanceId in the body
    const body = { services: cloudTranscoderServices(transcoder) };

    try {
        const url = `https://api.sd-rtn.com/v1/projects/${appid}/rtsc/cloud-transcoder/tasks?builderToken=${encodeURIComponent(builderToken)}`;
        const response = await proxyFetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body)
        });

        await ensureOk(response);
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);

        if (result.taskId) {
            transcodingTaskId = result.taskId;
            transcodingSequenceId = 1;
            syncTranscodingSequence(result);
            document.getElementById("ct-task-id").value = result.taskId;
            renderCTInfo(result, "CREATED");
            showPopup("Transcoding task created successfully!");
        } else {
            showPopup(`Error: ${result.message || "Failed to create transcoding task"}`);
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function queryTranscoding() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const taskIdInput = document.getElementById("ct-task-id").value.trim();
    const builderToken = getCTBuilderToken();

    if (!taskIdInput) {
        showPopup("Task ID is required for Query");
        return;
    }
    if (!builderToken) {
        showPopup("Builder Token is required for Query");
        return;
    }

    const responseEl = document.getElementById("ct-response");
    responseEl.textContent = "Querying transcoding task...";

    try {
        const response = await proxyFetch(`https://api.sd-rtn.com/v1/projects/${appid}/rtsc/cloud-transcoder/tasks/${encodeURIComponent(taskIdInput)}?builderToken=${encodeURIComponent(builderToken)}`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });
        const result = (await readResponseBody(response)) || {};
        responseEl.textContent = typeof result === "string" ? result : JSON.stringify(result, null, 2);

        if (!response.ok) {
            const msg = result.message || response.status;
            document.getElementById("ct-info").innerHTML = `<p class="text-sm text-red-400">Query failed: ${escapeHtml(msg)}</p>`;
            showPopup(`Query failed: ${msg}`);
            return;
        }

        if (result.taskId) {
            if (taskIdInput !== transcodingTaskId) {
                // Querying a different task: start sequencing from what the server reports
                transcodingTaskId = taskIdInput;
                transcodingSequenceId = 1;
            }
            syncTranscodingSequence(result);
            renderCTInfo(result, "Unknown");
            showPopup("Query completed!");
        } else {
            document.getElementById("ct-info").innerHTML = `<p class="text-sm text-gray-400">${escapeHtml(result.message || "Unexpected response (no taskId)")}</p>`;
            showPopup(result.message || "Unexpected query response");
        }
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function updateTranscoding() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const idInput = document.getElementById("ct-task-id").value.trim();
    const builderToken = getCTBuilderToken();

    if (!idInput) {
        showPopup("Task ID is required for Update");
        return;
    }
    if (!builderToken) {
        showPopup("Builder Token is required for Update");
        return;
    }

    const { transcoder, error } = buildTranscoderConfig();
    if (error) {
        showPopup(error);
        return;
    }

    if (idInput !== transcodingTaskId) {
        // Different task than the one we created/queried: Query first so sequenceId is correct
        transcodingTaskId = idInput;
        transcodingSequenceId = 1;
    }
    const sequenceId = transcodingSequenceId;
    // The only allowed updateMask value
    const updateMask = "services.cloudTranscoder.config";

    const responseEl = document.getElementById("ct-response");
    responseEl.textContent = "Updating transcoding task...";

    // Update sends the full config (no instanceId). Per docs only rtc audio/video inputs,
    // video input regions, and output audioOption/videoOption may actually change.
    const body = { services: cloudTranscoderServices(transcoder) };

    try {
        const url = `https://api.sd-rtn.com/v1/projects/${appid}/rtsc/cloud-transcoder/tasks/${encodeURIComponent(idInput)}?builderToken=${encodeURIComponent(builderToken)}&sequenceId=${sequenceId}&updateMask=${encodeURIComponent(updateMask)}`;
        const response = await proxyFetch(url, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body)
        });

        await ensureOk(response);
        transcodingSequenceId = sequenceId + 1;

        // 200 returns the task (taskId, status, sequenceId, ...)
        const result = await readResponseBody(response);
        if (result && typeof result === "object") {
            responseEl.textContent = JSON.stringify(result, null, 2);
            syncTranscodingSequence(result);
            if (result.taskId) renderCTInfo(result, "Unknown");
        } else {
            responseEl.textContent = result || `Update successful (sequenceId ${sequenceId})`;
        }
        showPopup("Transcoding task updated successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}\n\nHint: if the error mentions sequenceId, click Query first to sync it.`;
        showPopup(`Error: ${error.message}`);
    }
}

async function destroyTranscoding() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }

    const idInput = document.getElementById("ct-task-id").value.trim();
    const builderToken = getCTBuilderToken();

    if (!idInput) {
        showPopup("Task ID is required for Destroy");
        return;
    }
    if (!builderToken) {
        showPopup("Builder Token is required for Destroy");
        return;
    }

    const responseEl = document.getElementById("ct-response");
    responseEl.textContent = "Destroying transcoding task...";

    try {
        const url = `https://api.sd-rtn.com/v1/projects/${appid}/rtsc/cloud-transcoder/tasks/${encodeURIComponent(idInput)}?builderToken=${encodeURIComponent(builderToken)}`;
        const response = await proxyFetch(url, {
            method: "DELETE",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });

        await ensureOk(response);
        const result = await readResponseBody(response);
        const shown = result === null ? "" : (typeof result === "string" ? result : JSON.stringify(result, null, 2));

        if (response.status === 206) {
            // Still processing: the task is not gone yet. Poll Query with backoff.
            responseEl.textContent = `206 Partial Content: the task is still being destroyed. Click Query in a few seconds to confirm.\n\n${shown}`;
            showPopup("Destroy accepted but still processing. Query again shortly to confirm.");
            return;
        }

        responseEl.textContent = shown || `Transcoding task destroyed successfully (${response.status})`;
        transcodingTaskId = null;
        transcodingSequenceId = 1;
        document.getElementById("ct-info").innerHTML = '<p class="text-sm text-gray-400">Transcoding information will appear here</p>';
        showPopup("Transcoding task destroyed successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

// Cloud Transcoding Template Management
async function createOrUpdateCTTemplate() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    
    const templateId = document.getElementById("ct-template-id").value;
    const enabled = document.getElementById("ct-template-enabled").checked;
    const width = parseInt(document.getElementById("ct-template-width").value) || 1280;
    const height = parseInt(document.getElementById("ct-template-height").value) || 720;
    const fps = parseInt(document.getElementById("ct-template-fps").value) || 30;
    
    if (!templateId) {
        showPopup("Template ID is required");
        return;
    }
    
    // Validate max values
    if (width > 1920) {
        showPopup("Width cannot exceed 1920px");
        return;
    }
    if (height > 1920) {
        showPopup("Height cannot exceed 1920px");
        return;
    }
    if (fps > 60) {
        showPopup("FPS cannot exceed 60");
        return;
    }
    
    const responseEl = document.getElementById("ct-template-response");
    responseEl.textContent = "Creating/updating template...";
    
    const body = {
        enabled: enabled,
        video: {
            width: width,
            height: height,
            fps: fps
        }
    };
    
    try {
        const response = await proxyFetch(`https://api.sd-rtn.com/v1/projects/${appid}/rtls/abr/config/codecs/${encodeURIComponent(templateId)}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            },
            body: JSON.stringify(body)
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);
        showPopup(`Template "${templateId}" ${result.status === 'success' ? 'saved successfully' : 'operation completed'}!`);
        
        // Auto-refresh the templates list
        queryCTTemplates();
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        showPopup(`Error: ${error.message}`);
    }
}

async function queryCTTemplates() {
    try {
        validateCredentials();
    } catch (error) {
        showPopup(error.message);
        return;
    }
    
    const responseEl = document.getElementById("ct-template-response");
    const listEl = document.getElementById("ct-templates-list");
    responseEl.textContent = "Querying templates...";
    
    try {
        const response = await proxyFetch(`https://api.sd-rtn.com/v1/projects/${appid}/rtls/abr/config/codecs`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "Authorization": getAuthHeaders()
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }
        
        const result = await response.json();
        responseEl.textContent = JSON.stringify(result, null, 2);
        
        // Display templates in a nice format
        if (result.data && result.data.codecs && result.data.codecs.length > 0) {
            listEl.innerHTML = result.data.codecs.map(codec => `
                <div class="border border-gray-700 rounded p-3 mb-2">
                    <div class="flex justify-between items-center mb-2">
                        <span class="font-semibold">${codec.id}</span>
                        <span class="text-sm ${codec.enabled ? 'text-green-400' : 'text-red-400'}">
                            ${codec.enabled ? '✓ Enabled' : '✗ Disabled'}
                        </span>
                    </div>
                    <div class="text-sm text-gray-400">
                        <p>Resolution: ${codec.video.width}x${codec.video.height}</p>
                        <p>FPS: ${codec.video.fps}</p>
                    </div>
                </div>
            `).join('');
            
            const multibitrateStatus = result.data.enabled ? 
                '<p class="text-green-400 text-sm mb-2">Multi-bitrate function: Enabled</p>' : 
                '<p class="text-red-400 text-sm mb-2">Multi-bitrate function: Disabled</p>';
            listEl.innerHTML = multibitrateStatus + listEl.innerHTML;
        } else {
            listEl.innerHTML = '<p class="text-sm text-gray-400">No templates found</p>';
        }
        
        showPopup("Templates retrieved successfully!");
    } catch (error) {
        responseEl.textContent = `Error: ${error.message}`;
        listEl.innerHTML = '<p class="text-sm text-red-400">Error loading templates</p>';
        showPopup(`Error: ${error.message}`);
    }
}

// ============================================
// AGORA RTC - JOIN AS HOST
// ============================================

// ============================================
// AGORA RTC - UNIFIED VIDEO PLAYER FUNCTIONS
// ============================================

async function joinChannelAsHost() {
    try {
        if (!appid || appid.trim() === "") {
            throw new Error("App ID is required. Please set API credentials first.");
        }
    } catch (error) {
        showPopup(error.message);
        return;
    }
    
    const channel = document.getElementById("host-channel").value;
    const uidInput = document.getElementById("host-uid").value;
    const uid = uidInput ? parseInt(uidInput) : null;
    const token = document.getElementById("host-token").value || null;
    
    if (!channel) {
        showPopup("Channel Name is required");
        return;
    }
    
    const videoPlayerEl = document.getElementById("host-video-player");
    const statusEl = document.getElementById("host-status");
    const controlsEl = document.getElementById("host-controls");
    
    // Leave existing channel if any
    await leaveHostChannel();
    
    // Create new client
    hostRtcClient = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
    
    // Set client role to host
    await hostRtcClient.setClientRole("host");
    
    try {
        // Get camera and microphone
        localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        localVideoTrack = await AgoraRTC.createCameraVideoTrack();
        
        // Join channel
        const userUid = await hostRtcClient.join(appid, channel, token, uid);
        statusEl.textContent = `Joined as host (UID: ${userUid})`;
        showPopup(`Joined channel as host (UID: ${userUid})`);
        
        // Publish local tracks
        await hostRtcClient.publish([localAudioTrack, localVideoTrack]);
        
        // Play local video
        videoPlayerEl.innerHTML = "";
        localVideoTrack.play(videoPlayerEl);
        
        // Show controls
        controlsEl.classList.remove("hidden");
        
        // Setup mute/unmute button handlers
        setupHostControls();
        
        // Listen for remote users (optional for host)
        hostRtcClient.on("user-published", async (user, mediaType) => {
            if (mediaType === "audio") {
                await hostRtcClient.subscribe(user, mediaType);
                user.audioTrack?.play();
            }
        });
    } catch (error) {
        showPopup(`Error joining channel: ${error.message}`);
        statusEl.textContent = `Error: ${error.message}`;
        console.error(error);
        // Clean up tracks on error
        if (localAudioTrack) {
            localAudioTrack.close();
            localAudioTrack = null;
        }
        if (localVideoTrack) {
            localVideoTrack.close();
            localVideoTrack = null;
        }
        hostRtcClient = null;
    }
}

async function leaveHostChannel() {
    const videoPlayerEl = document.getElementById("host-video-player");
    const statusEl = document.getElementById("host-status");
    const controlsEl = document.getElementById("host-controls");
    
    try {
        // Clean up local tracks
        if (localAudioTrack) {
            localAudioTrack.close();
            localAudioTrack = null;
        }
        if (localVideoTrack) {
            localVideoTrack.close();
            localVideoTrack = null;
        }
        
        // Leave channel
        if (hostRtcClient) {
            await hostRtcClient.leave();
            hostRtcClient = null;
        }
        
        // Reset button states
        const micBtn = document.getElementById("toggleMicBtn");
        const cameraBtn = document.getElementById("toggleCameraBtn");
        if (micBtn) {
            micBtn.classList.remove("muted");
            micBtn.title = "Mute Microphone";
            const micIcon = micBtn.querySelector(".mic-icon");
            const micOffIcon = micBtn.querySelector(".mic-off-icon");
            if (micIcon) micIcon.classList.remove("hidden");
            if (micOffIcon) micOffIcon.classList.add("hidden");
        }
        if (cameraBtn) {
            cameraBtn.classList.remove("muted");
            cameraBtn.title = "Mute Camera";
            const cameraIcon = cameraBtn.querySelector(".camera-icon");
            const cameraOffIcon = cameraBtn.querySelector(".camera-off-icon");
            if (cameraIcon) cameraIcon.classList.remove("hidden");
            if (cameraOffIcon) cameraOffIcon.classList.add("hidden");
        }
        
        videoPlayerEl.innerHTML = '<div class="video-player-placeholder"><div>No video stream - Join as host to view</div></div>';
        statusEl.textContent = "Left host channel";
        controlsEl.classList.add("hidden");
        showPopup("Left host channel successfully");
    } catch (error) {
        showPopup(`Error leaving channel: ${error.message}`);
        statusEl.textContent = `Error: ${error.message}`;
        console.error(error);
    }
}

function setupHostControls() {
    const toggleMicBtn = document.getElementById("toggleMicBtn");
    const toggleCameraBtn = document.getElementById("toggleCameraBtn");
    
    // Remove existing listeners by cloning
    const newMicBtn = toggleMicBtn.cloneNode(true);
    toggleMicBtn.parentNode.replaceChild(newMicBtn, toggleMicBtn);
    const newCameraBtn = toggleCameraBtn.cloneNode(true);
    toggleCameraBtn.parentNode.replaceChild(newCameraBtn, toggleCameraBtn);
    
    // Setup mic toggle
    document.getElementById("toggleMicBtn").addEventListener("click", async () => {
        if (!localAudioTrack) return;
        
        const micBtn = document.getElementById("toggleMicBtn");
        const micIcon = micBtn.querySelector(".mic-icon");
        const micOffIcon = micBtn.querySelector(".mic-off-icon");
        
        try {
            if (micBtn.classList.contains("muted")) {
                // Currently muted, unmute it
                await localAudioTrack.setEnabled(true);
                micBtn.classList.remove("muted");
                micBtn.title = "Mute Microphone";
                micIcon.classList.remove("hidden");
                micOffIcon.classList.add("hidden");
            } else {
                // Currently unmuted, mute it
                await localAudioTrack.setEnabled(false);
                micBtn.classList.add("muted");
                micBtn.title = "Unmute Microphone";
                micIcon.classList.add("hidden");
                micOffIcon.classList.remove("hidden");
            }
        } catch (error) {
            console.error("Failed to toggle microphone:", error);
            showPopup(`Error toggling microphone: ${error.message}`);
        }
    });
    
    // Setup camera toggle
    document.getElementById("toggleCameraBtn").addEventListener("click", async () => {
        if (!localVideoTrack) return;
        
        const cameraBtn = document.getElementById("toggleCameraBtn");
        const cameraIcon = cameraBtn.querySelector(".camera-icon");
        const cameraOffIcon = cameraBtn.querySelector(".camera-off-icon");
        
        try {
            if (cameraBtn.classList.contains("muted")) {
                // Currently muted, unmute it
                await localVideoTrack.setEnabled(true);
                cameraBtn.classList.remove("muted");
                cameraBtn.title = "Mute Camera";
                cameraIcon.classList.remove("hidden");
                cameraOffIcon.classList.add("hidden");
            } else {
                // Currently unmuted, mute it
                await localVideoTrack.setEnabled(false);
                cameraBtn.classList.add("muted");
                cameraBtn.title = "Unmute Camera";
                cameraIcon.classList.add("hidden");
                cameraOffIcon.classList.remove("hidden");
            }
        } catch (error) {
            console.error("Failed to toggle camera:", error);
            showPopup(`Error toggling camera: ${error.message}`);
        }
    });
}

// Track current video subscription for audience
let currentVideoUser = null;
let previousVideoUser = null;
let videoPublishers = new Map(); // Map of UID -> user object
let isManualVideoSelection = false; // Track if user manually selected a video

// Helper function to update video selector dropdown
function updateAudienceVideoSelector() {
    const selector = document.getElementById("audience-video-select");
    const selectorContainer = document.getElementById("audience-video-selector");
    
    if (!selector || !selectorContainer) return;
    
    // Clear existing options except "Auto"
    selector.innerHTML = '<option value="auto">Auto (Most Recent)</option>';
    
    // Add option for each video publisher
    videoPublishers.forEach((user, uid) => {
        const option = document.createElement("option");
        option.value = uid;
        option.textContent = `User ${uid}`;
        selector.appendChild(option);
    });
    
    // Show selector if there are video publishers
    if (videoPublishers.size > 0) {
        selectorContainer.classList.remove("hidden");
    } else {
        selectorContainer.classList.add("hidden");
    }
}

// Helper function to switch video subscription
async function switchAudienceVideo(targetUid) {
    if (!audienceRtcClient) return;
    
    const videoPlayerEl = document.getElementById("audience-video-player");
    
    if (targetUid === "auto") {
        // Switch to auto mode
        isManualVideoSelection = false;
        // Switch to most recent publisher if available
        if (videoPublishers.size > 0) {
            const publishers = Array.from(videoPublishers.values());
            const latestUser = publishers[publishers.length - 1];
            if (latestUser && latestUser.videoTrack) {
                videoPlayerEl.innerHTML = "";
                latestUser.videoTrack.play(videoPlayerEl);
                currentVideoUser = latestUser;
                console.log(`Auto mode: Switched to most recent user ${latestUser.uid}`);
            }
        }
    } else {
        // Manual selection
        isManualVideoSelection = true;
        const targetUser = videoPublishers.get(targetUid);
        
        if (targetUser && targetUser.videoTrack) {
            videoPlayerEl.innerHTML = "";
            targetUser.videoTrack.play(videoPlayerEl);
            previousVideoUser = currentVideoUser;
            currentVideoUser = targetUser;
            console.log(`Manually switched to user ${targetUid}`);
        }
    }
}

async function joinChannelAsAudience() {
    try {
        if (!appid || appid.trim() === "") {
            throw new Error("App ID is required. Please set API credentials first.");
        }
    } catch (error) {
        showPopup(error.message);
        return;
    }
    
    const channel = document.getElementById("audience-channel").value;
    const uidInput = document.getElementById("audience-uid").value;
    const uid = uidInput ? parseInt(uidInput) : null;
    const token = document.getElementById("audience-token").value || null;
    
    if (!channel) {
        showPopup("Channel Name is required");
        return;
    }
    
    const videoPlayerEl = document.getElementById("audience-video-player");
    const statusEl = document.getElementById("audience-status");
    
    // Leave existing channel if any
    await leaveAudienceChannel();
    
    // Reset video user tracking
    currentVideoUser = null;
    previousVideoUser = null;
    videoPublishers.clear();
    isManualVideoSelection = false;
    
    // Setup video selector change handler
    const videoSelect = document.getElementById("audience-video-select");
    if (videoSelect) {
        videoSelect.value = "auto";
        videoSelect.onchange = (e) => {
            switchAudienceVideo(e.target.value);
        };
    }
    
    // Create new client
    audienceRtcClient = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
    
    // Set client role to audience
    await audienceRtcClient.setClientRole("audience");
    
    // Join channel
    try {
        const userUid = await audienceRtcClient.join(appid, channel, token, uid);
        statusEl.textContent = `Joined as audience (UID: ${userUid})`;
        showPopup(`Joined channel as audience (UID: ${userUid})`);
        
        // Listen for remote users
        audienceRtcClient.on("user-published", async (user, mediaType) => {
            console.log(`User ${user.uid} published ${mediaType}`);
            
            // Always subscribe to audio from all users
            if (mediaType === "audio") {
                await audienceRtcClient.subscribe(user, mediaType);
                user.audioTrack?.play();
                console.log(`Subscribed to audio from user ${user.uid}`);
            }
            
            // For video: track the publisher and subscribe
            if (mediaType === "video") {
                // Subscribe to the video
                await audienceRtcClient.subscribe(user, mediaType);
                
                // Add to video publishers map
                videoPublishers.set(user.uid.toString(), user);
                updateAudienceVideoSelector();
                
                // Only auto-switch if not in manual selection mode
                if (!isManualVideoSelection) {
                    // Store previous video user before switching
                    if (currentVideoUser && currentVideoUser.uid !== user.uid) {
                        previousVideoUser = currentVideoUser;
                    }
                    
                    // Switch to the new video user (most recent)
                    currentVideoUser = user;
                const remoteVideoTrack = user.videoTrack;
                if (remoteVideoTrack) {
                    videoPlayerEl.innerHTML = "";
                    remoteVideoTrack.play(videoPlayerEl);
                        console.log(`Auto mode: Now displaying video from user ${user.uid}`);
                    }
                } else {
                    console.log(`Manual mode: User ${user.uid} added to list but not auto-switching`);
                }
            }
        });
        
        // Handle user unpublished
        audienceRtcClient.on("user-unpublished", async (user, mediaType) => {
            console.log(`User ${user.uid} unpublished ${mediaType}`);
            
            if (mediaType === "video") {
                // Remove from publishers map
                videoPublishers.delete(user.uid.toString());
                updateAudienceVideoSelector();
                
                if (currentVideoUser && currentVideoUser.uid === user.uid) {
                    // Current video user stopped publishing
                    if (!isManualVideoSelection && previousVideoUser && previousVideoUser.videoTrack) {
                        // Auto mode: switch back to previous user
                        console.log(`Auto mode: Switching back to previous user ${previousVideoUser.uid}`);
                        videoPlayerEl.innerHTML = "";
                        previousVideoUser.videoTrack.play(videoPlayerEl);
                        currentVideoUser = previousVideoUser;
                        previousVideoUser = null;
                    } else if (videoPublishers.size > 0) {
                        // Try to switch to any available publisher
                        const publishers = Array.from(videoPublishers.values());
                        const nextUser = publishers[publishers.length - 1];
                        if (nextUser && nextUser.videoTrack) {
                            console.log(`Switching to available user ${nextUser.uid}`);
                            videoPlayerEl.innerHTML = "";
                            nextUser.videoTrack.play(videoPlayerEl);
                            currentVideoUser = nextUser;
                        }
                    } else {
                        // No other publishers available
            videoPlayerEl.innerHTML = '<div class="video-player-placeholder"><div>No video stream</div></div>';
                        currentVideoUser = null;
                        previousVideoUser = null;
                    }
                }
            }
        });
        
        // Handle user left
        audienceRtcClient.on("user-left", (user) => {
            console.log(`User ${user.uid} left the channel`);
            
            // Remove from publishers map
            videoPublishers.delete(user.uid.toString());
            updateAudienceVideoSelector();
            
            if (currentVideoUser && currentVideoUser.uid === user.uid) {
                currentVideoUser = null;
                
                // Try to switch to another available publisher
                if (videoPublishers.size > 0) {
                    const publishers = Array.from(videoPublishers.values());
                    const nextUser = publishers[publishers.length - 1];
                    if (nextUser && nextUser.videoTrack) {
                        console.log(`User left: Switching to user ${nextUser.uid}`);
                        videoPlayerEl.innerHTML = "";
                        nextUser.videoTrack.play(videoPlayerEl);
                        currentVideoUser = nextUser;
                    }
                } else {
                    videoPlayerEl.innerHTML = '<div class="video-player-placeholder"><div>No video stream</div></div>';
                }
            }
            if (previousVideoUser && previousVideoUser.uid === user.uid) {
                previousVideoUser = null;
            }
        });
    } catch (error) {
        showPopup(`Error joining channel: ${error.message}`);
        statusEl.textContent = `Error: ${error.message}`;
        console.error(error);
        audienceRtcClient = null;
    }
}

async function leaveAudienceChannel() {
    const videoPlayerEl = document.getElementById("audience-video-player");
    const statusEl = document.getElementById("audience-status");
    const selectorContainer = document.getElementById("audience-video-selector");
    
    try {
        // Leave channel
        if (audienceRtcClient) {
            await audienceRtcClient.leave();
            audienceRtcClient = null;
        }
        
        // Reset video user tracking
        currentVideoUser = null;
        previousVideoUser = null;
        videoPublishers.clear();
        isManualVideoSelection = false;
        
        // Hide video selector
        if (selectorContainer) {
            selectorContainer.classList.add("hidden");
        }
        
        videoPlayerEl.innerHTML = '<div class="video-player-placeholder"><div>No video stream - Join as audience to view</div></div>';
        statusEl.textContent = "Left audience channel";
        showPopup("Left audience channel successfully");
    } catch (error) {
        showPopup(`Error leaving channel: ${error.message}`);
        statusEl.textContent = `Error: ${error.message}`;
        console.error(error);
    }
}

// ============================================
// TOKEN GENERATION
// ============================================

async function generateToken(service) {
    try {
        if (!appid || appid.trim() === "") {
            showPopup("App ID is required. Please set API credentials first.");
            return;
        }
        if (!appCertificate || appCertificate.trim() === "") {
            showPopup("App Certificate is required for token generation. Please set it in API Credentials.");
            return;
        }
    } catch (error) {
        showPopup(error.message);
        return;
    }
    
    try {

        let channel, uidInput, uid, tokenFieldId, role;

        if (service === "host") {
            // Host token generation
            channel = document.getElementById("host-channel").value;
            uidInput = document.getElementById("host-uid").value;
            const parsedUid = (uidInput && uidInput.toString().trim() !== "") ? parseInt(uidInput) : NaN;
            uid = !isNaN(parsedUid) ? parsedUid : 0;
            tokenFieldId = "host-token";
            role = RtcRole.PUBLISHER;
        } else if (service === "audience") {
            // Audience token generation
            channel = document.getElementById("audience-channel").value;
            uidInput = document.getElementById("audience-uid").value;
            const parsedUid = (uidInput && uidInput.toString().trim() !== "") ? parseInt(uidInput) : NaN;
            uid = !isNaN(parsedUid) ? parsedUid : 0;
            tokenFieldId = "audience-token";
            role = RtcRole.SUBSCRIBER;
        } else {
            const channelMap = {
                mp: "mp-channel",
                mps: "mps-channel",
                mg: "mg-channel"
            };
            channel = document.getElementById(channelMap[service]).value;
            
            const uidMap = {
                mp: "mp-uid",
                mps: "mps-uid",
                mg: "mg-uid"
            };
            uidInput = document.getElementById(uidMap[service]).value;
            const parsedUid = (uidInput && uidInput.toString().trim() !== "") ? parseInt(uidInput) : NaN;
            uid = !isNaN(parsedUid) ? parsedUid : 0;

            // Media Pull's cloud player publishes into the channel, so it needs the publisher role
            role = (service === "mps" || service === "mp") ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;

            const tokenMap = {
                mp: "mp-token"
            };
            tokenFieldId = tokenMap[service];
        }
        
        if (!channel) {
            showPopup("Channel Name is required");
            return;
        }

        const TOKEN_EXPIRE = 1800; // 30 minutes in seconds
        const PRIVILEGE_EXPIRE = 1800; // 30 minutes in seconds

        const token = await RtcTokenBuilder.buildTokenWithUid(
            appid,
            appCertificate,
            channel,
            uid,
            role,
            TOKEN_EXPIRE,
            PRIVILEGE_EXPIRE
        );

        document.getElementById(tokenFieldId).value = token;
        showPopup("Token generated successfully!");
    } catch (error) {
        showPopup(`Error generating token: ${error.message}`);
        console.error("Token generation error:", error);
    }
}

// ============================================
// ID MANAGEMENT HELPER FUNCTIONS
// ============================================


function copyToClipboard(elementId) {
    const element = document.getElementById(elementId);
    if (element && element.value) {
        element.select();
        document.execCommand('copy');
        showPopup("Copied to clipboard!");
    } else {
        showPopup("No ID to copy");
    }
}



// Initialize on load
window.addEventListener("load", () => {
    if (customerId && customerSecret && appid) {
        document.getElementById("customerId").value = customerId;
        document.getElementById("customerSecret").value = customerSecret;
        document.getElementById("appid").value = appid;
        if (appCertificate) {
            document.getElementById("appCertificate").value = appCertificate;
        }
        document.getElementById("region").value = region;
    }
    
    // Load saved OBS WebSocket password
    const savedPassword = localStorage.getItem("obsWebSocketPassword");
    if (savedPassword) {
        const mgPassword = document.getElementById("mg-obs-password");
        const panelPassword = document.getElementById("obs-panel-password");
        if (mgPassword) mgPassword.value = savedPassword;
        if (panelPassword) panelPassword.value = savedPassword;
    }
    
    // Setup Media Gateway template checkbox toggles
    const videoEnabledCheckbox = document.getElementById("mg-tmpl-video-enabled");
    const audioEnabledCheckbox = document.getElementById("mg-tmpl-audio-enabled");
    const videoSettings = document.getElementById("mg-tmpl-video-settings");
    const audioSettings = document.getElementById("mg-tmpl-audio-settings");
    
    if (videoEnabledCheckbox && videoSettings) {
        videoEnabledCheckbox.addEventListener("change", function() {
            videoSettings.style.display = this.checked ? "block" : "none";
        });
    }
    
    if (audioEnabledCheckbox && audioSettings) {
        audioEnabledCheckbox.addEventListener("change", function() {
            audioSettings.style.display = this.checked ? "block" : "none";
        });
        // Initially hide audio settings since it's unchecked by default
        audioSettings.style.display = "none";
    }
});

// ============================================
// COPY JSON FUNCTIONS AND MODAL
// ============================================

function showJSONModal(title, jsonObject) {
    const jsonModal = document.getElementById('jsonDisplayModal');
    const jsonModalTitle = document.getElementById('jsonModalTitle');
    const jsonModalContent = document.getElementById('jsonModalContent');
    
    if (jsonModal && jsonModalTitle && jsonModalContent) {
        jsonModalTitle.textContent = title;
        jsonModalContent.textContent = JSON.stringify(jsonObject, null, 2);
        jsonModal.classList.remove('hidden');
        // Prevent body scroll when modal is open
        document.body.style.overflow = 'hidden';
    }
}

function copyResponseToClipboard(responseId) {
    const responseEl = document.getElementById(responseId);
    if (responseEl && responseEl.textContent) {
        navigator.clipboard.writeText(responseEl.textContent);
        showPopup("Response copied to clipboard!");
    }
}

// Cloud Transcoding Copy JSON Functions
function copyCTCreateJSON() {
    try {
        const { transcoder, error } = buildTranscoderConfig();
        if (error) {
            showPopup(error);
            return;
        }
        showJSONModal('Cloud Transcoding Create Task JSON', { services: cloudTranscoderServices(transcoder) });
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

function copyCTUpdateJSON() {
    try {
        const { transcoder, error } = buildTranscoderConfig();
        if (error) {
            showPopup(error);
            return;
        }
        const title = `Cloud Transcoding Update JSON (?sequenceId=${transcodingSequenceId}&updateMask=services.cloudTranscoder.config)`;
        showJSONModal(title, { services: cloudTranscoderServices(transcoder) });
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

// Media Pull Copy JSON Functions  
function copyMPStartJSON() {
    try {
        showJSONModal('Media Pull Start JSON', buildMediaPullStartBody());
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

function copyMPUpdateJSON() {
    try {
        const playerId = document.getElementById("mp-player-id").value.trim();
        showJSONModal('Media Pull Update JSON', buildMediaPullUpdateBody(playerId));
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

// Media Push Copy JSON Functions
function copyMPushStartJSON() {
    try {
        const { body, regionHintIp, errors } = buildMediaPushStartBody();
        if (errors.length) showPopup(`Note: ${errors.join("; ")}`);
        const title = regionHintIp ? `Media Push Start JSON (?regionHintIp=${regionHintIp})` : 'Media Push Start JSON';
        showJSONModal(title, body);
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

function copyMPushUpdateJSON() {
    try {
        const { body, errors } = buildMediaPushUpdateBody();
        if (errors.length) showPopup(`Note: ${errors.join("; ")}`);
        showJSONModal('Media Push Update JSON', body);
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

function copyMGCreateKeyJSON() {
    try {
        showJSONModal('Media Gateway Create Stream Key JSON', buildMediaGatewayStreamKeyBody());
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

function copyMGCreateTemplateJSON() {
    try {
        const { body, errors } = buildMediaGatewayTemplateBody();
        if (errors.length) showPopup(`Note: ${errors.join("; ")}`);
        showJSONModal('Media Gateway Create/Reset Template JSON (PUT)', body);
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

function copyMGUpdateTemplateJSON() {
    try {
        const { body, errors } = buildMediaGatewayTemplateBody();
        if (errors.length) showPopup(`Note: ${errors.join("; ")}`);
        showJSONModal('Media Gateway Update Template JSON (PATCH)', body);
    } catch (error) {
        showPopup(`Error showing JSON: ${error.message}`);
    }
}

// Function to close JSON modal and restore body scroll
function closeJSONModal() {
    const jsonModal = document.getElementById('jsonDisplayModal');
    if (jsonModal) {
        jsonModal.classList.add('hidden');
        // Restore body scroll when modal is closed
        document.body.style.overflow = '';
    }
}

// JSON Modal event handlers
document.addEventListener('DOMContentLoaded', function() {
    const jsonModal = document.getElementById('jsonDisplayModal');
    const closeJsonModal = document.getElementById('closeJsonModal');
    const closeJsonModalBtn = document.getElementById('closeJsonModalBtn');
    const copyJsonFromModal = document.getElementById('copyJsonFromModal');
    
    // Close modal when clicking the X button
    if (closeJsonModal) {
        closeJsonModal.addEventListener('click', function() {
            closeJSONModal();
        });
    }
    
    // Close modal when clicking the Close button
    if (closeJsonModalBtn) {
        closeJsonModalBtn.addEventListener('click', function() {
            closeJSONModal();
        });
    }
    
    // Copy JSON from modal
    if (copyJsonFromModal) {
        copyJsonFromModal.addEventListener('click', function() {
            const jsonContent = document.getElementById('jsonModalContent');
            if (jsonContent) {
                navigator.clipboard.writeText(jsonContent.textContent);
                showPopup("JSON copied to clipboard!");
            }
        });
    }
    
    // Close modal when clicking outside
    if (jsonModal) {
        jsonModal.addEventListener('click', function(e) {
            if (e.target === this) {
                closeJSONModal();
            }
        });
    }
});

