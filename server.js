// Local development server (alternative to `netlify dev`).
// Serves the frontend and runs the same proxy function Netlify uses, at the same path,
// so the app works unchanged: /.netlify/functions/proxy/{host}/{path}
//
// Requires Node 18+ (global fetch).
// Run: npm install && npm start   ->   http://localhost:8000

const express = require('express');
const cors = require('cors');
const path = require('path');
const { handler: proxyHandler } = require('./netlify/functions/proxy');

const app = express();
const PORT = process.env.PORT || 8000;
const FRONTEND_DIR = path.join(__dirname, 'frontend');

app.use(cors());

// Forward proxy requests to the Netlify function handler
app.all('/.netlify/functions/proxy/*', express.text({ type: '*/*', limit: '5mb' }), async (req, res) => {
    try {
        const queryIndex = req.originalUrl.indexOf('?');
        const queryStringParameters = queryIndex >= 0
            ? Object.fromEntries(new URLSearchParams(req.originalUrl.slice(queryIndex + 1)))
            : {};

        const result = await proxyHandler({
            httpMethod: req.method,
            path: req.path,
            headers: req.headers,
            queryStringParameters,
            body: typeof req.body === 'string' && req.body.length > 0 ? req.body : null,
        });

        res.status(result.statusCode);
        Object.entries(result.headers || {}).forEach(([key, value]) => res.setHeader(key, value));
        res.send(result.body);
    } catch (error) {
        console.error('Proxy error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Serve the frontend
app.use(express.static(FRONTEND_DIR));
app.get('*', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`\n✅ Server running at http://localhost:${PORT}`);
    console.log('📡 Agora API requests are proxied through /.netlify/functions/proxy/*\n');
});
