/**
 * Run once to get your TikTok REFRESH_TOKEN.
 * Usage: npx ts-node src/auth-tiktok.ts
 */
import * as dotenv from 'dotenv';
dotenv.config();

import * as http from 'http';
import * as crypto from 'crypto';
import fetch from 'node-fetch';

const CLIENT_KEY = process.env.TIKTOK_CLIENT_KEY;
const CLIENT_SECRET = process.env.TIKTOK_CLIENT_SECRET;
const REDIRECT_URI = 'http://localhost:3000/callback';

if (!CLIENT_KEY || !CLIENT_SECRET) {
  console.error('Missing TIKTOK_CLIENT_KEY or TIKTOK_CLIENT_SECRET in .env');
  process.exit(1);
}

const state = crypto.randomBytes(8).toString('hex');

const authUrl =
  `https://www.tiktok.com/v2/auth/authorize/` +
  `?client_key=${CLIENT_KEY}` +
  `&scope=video.publish,video.upload` +
  `&response_type=code` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&state=${state}`;

console.log('\n========================================');
console.log('Open this URL in your browser:');
console.log('');
console.log(authUrl);
console.log('');
console.log('Waiting for callback on http://localhost:3000/callback ...');
console.log('========================================\n');

const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith('/callback')) return;

  const url = new URL(req.url, 'http://localhost:3000');
  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    res.end(`<h2>Error: ${error}</h2>`);
    console.error('TikTok auth error:', error);
    server.close();
    return;
  }

  if (returnedState !== state) {
    res.end('<h2>State mismatch — possible CSRF. Try again.</h2>');
    server.close();
    return;
  }

  if (!code) {
    res.end('<h2>No code returned.</h2>');
    server.close();
    return;
  }

  console.log('Got auth code, exchanging for tokens...');

  const tokenResp = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: CLIENT_KEY!,
      client_secret: CLIENT_SECRET!,
      code,
      grant_type: 'authorization_code',
      redirect_uri: REDIRECT_URI,
    }).toString(),
  });

  const tokenData = (await tokenResp.json()) as any;

  if (!tokenData.refresh_token) {
    res.end(`<h2>Token exchange failed</h2><pre>${JSON.stringify(tokenData, null, 2)}</pre>`);
    console.error('Token exchange failed:', tokenData);
    server.close();
    return;
  }

  res.end('<h2>Success! You can close this tab and check your terminal.</h2>');

  console.log('\n========================================');
  console.log('Add these to your .env file:');
  console.log('');
  console.log(`TIKTOK_REFRESH_TOKEN=${tokenData.refresh_token}`);
  console.log('');
  console.log(`Access token (expires in ${tokenData.expires_in}s — not needed, refresh token handles it)`);
  console.log(`Refresh token expires in: ${tokenData.refresh_expires_in}s (~${Math.round(tokenData.refresh_expires_in / 86400)} days)`);
  console.log('========================================\n');

  server.close();
});

server.listen(3000);
