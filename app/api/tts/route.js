import { NextResponse } from 'next/server';
import http from 'node:http';
import https from 'node:https';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Disk cache directory — lives in public/tts-cache/ so Next.js serves files directly
const CACHE_DIR = join(process.cwd(), 'public', 'tts-cache');
try { mkdirSync(CACHE_DIR, { recursive: true }); } catch {}

function cacheKey(text, voice) {
  return createHash('md5').update(`${voice}::${text}`).digest('hex');
}

// Kokoro TTS voices available
export const KOKORO_VOICES = [
  { id: 'af_sky',      label: 'Sky (Female, American)',      gender: 'female' },
  { id: 'af_bella',    label: 'Bella (Female, American)',    gender: 'female' },
  { id: 'af_sarah',    label: 'Sarah (Female, American)',    gender: 'female' },
  { id: 'af_nicole',   label: 'Nicole (Female, American)',   gender: 'female' },
  { id: 'bf_emma',     label: 'Emma (Female, British)',      gender: 'female' },
  { id: 'bf_isabella', label: 'Isabella (Female, British)',  gender: 'female' },
  { id: 'am_adam',     label: 'Adam (Male, American)',       gender: 'male'   },
  { id: 'am_michael',  label: 'Michael (Male, American)',    gender: 'male'   },
  { id: 'bm_george',   label: 'George (Male, British)',      gender: 'male'   },
  { id: 'bm_lewis',    label: 'Lewis (Male, British)',       gender: 'male'   },
];

function proxyRequest(urlStr, body, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const mod = parsed.protocol === 'https:' ? https : http;
    const reqOpts = {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };
    const req = mod.request(reqOpts, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, buf: Buffer.concat(chunks) }));
    });
    req.setTimeout(timeoutMs, () => { req.destroy(); reject(new Error('TTS request timed out')); });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

export async function POST(req) {
  try {
    const reqBody = await req.json();
    const { text, voice = 'af_sky', speed = 1.0 } = reqBody;
    if (!text) return NextResponse.json({ error: 'text is required' }, { status: 400 });

    const hash = cacheKey(text, voice);
    const cachePath = join(CACHE_DIR, `${hash}.mp3`);

    // Serve from disk cache if available (instant — no Kokoro call)
    if (existsSync(cachePath)) {
      console.log('[TTS] cache hit:', hash.substring(0, 8));
      const buf = readFileSync(cachePath);
      return new NextResponse(buf, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': buf.length.toString(), 'X-TTS-Cache': 'hit' },
      });
    }

    console.log('[TTS] cache miss, generating:', voice, text.substring(0, 60));
    const kokoroHost = process.env.KOKORO_HOST || 'http://kokoro-tts:8880';
    const body = JSON.stringify({ model: 'kokoro', input: text, voice, speed });

    const { status, headers, buf } = await proxyRequest(`${kokoroHost}/v1/audio/speech`, body);

    if (status !== 200) {
      return NextResponse.json({ error: `Kokoro returned ${status}`, detail: buf.toString().substring(0, 200) }, { status: 502 });
    }

    // Save to disk cache for future use
    try { writeFileSync(cachePath, buf); } catch (e) { console.warn('[TTS] cache write failed:', e.message); }

    const contentType = headers['content-type'] || 'audio/mpeg';
    return new NextResponse(buf, {
      status: 200,
      headers: { 'Content-Type': contentType, 'Content-Length': buf.length.toString(), 'X-TTS-Cache': 'miss' },
    });
  } catch (error) {
    console.error('TTS route error:', error);
    return NextResponse.json({ error: 'TTS failed', detail: error.message }, { status: 500 });
  }
}

// Return voice list for the settings page
export async function GET() {
  return NextResponse.json({ voices: KOKORO_VOICES });
}
