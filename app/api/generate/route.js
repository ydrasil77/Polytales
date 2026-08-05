import { NextResponse } from 'next/server';
import http from 'node:http';
import https from 'node:https';

// Node http/https request with configurable timeout — avoids undici's hardcoded headersTimeout
// which is too short for large Ollama models that take time to load and start generating.
function nodeRequest(urlStr, options, timeoutMs = 600_000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const mod = parsed.protocol === 'https:' ? https : http;
    const body = options.body;
    const reqOptions = {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: options.method || 'GET',
      headers: { ...options.headers, 'Content-Length': Buffer.byteLength(body) },
    };
    const req = mod.request(reqOptions, (res) => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => resolve({ ok: res.statusCode < 400, json: () => JSON.parse(raw) }));
    });
    req.setTimeout(timeoutMs, () => { req.destroy(); reject(new Error('Ollama request timed out')); });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// Abstracted LLM Generator
// Supports both Requesty.ai and local Ollama deployments via ENV vars.
export async function POST(req) {
  try {
    const body = await req.json();
    const { prompt, systemPrompt, provider = 'requesty', model = 'llama3', temperature = 0.7, requestyKey, ollamaHost: clientOllamaHost } = body;

    let generatedText = '';

    if (provider === 'requesty') {
      const apiKey = requestyKey || process.env.REQUESTY_API_KEY;
      if (!apiKey) {
        return NextResponse.json({ error: 'Requesty API Key missing' }, { status: 400 });
      }

      // Example Requesty.ai call (assuming standard OpenAI compatible endpoint)
      const res = await fetch('https://router.requesty.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt }
          ],
          temperature
        })
      });

      if (!res.ok) {
        const errText = await res.text();
        const detail = errText.startsWith('<') ? `HTTP ${res.status} ${res.statusText}` : errText.substring(0, 200);
        return NextResponse.json({ error: `Requesty error: ${detail}` }, { status: res.status });
      }

      const data = await res.json();
      if (!data.choices?.[0]?.message?.content) {
        return NextResponse.json({ error: `Requesty returned unexpected response: ${JSON.stringify(data).substring(0, 200)}` }, { status: 500 });
      }
      generatedText = data.choices[0].message.content;

    } else if (provider === 'ollama') {
      // Local Ollama instance — use nodeRequest to bypass undici headersTimeout
      const ollamaHost = clientOllamaHost || process.env.OLLAMA_HOST || 'http://localhost:11434';
      
      const res = await nodeRequest(`${ollamaHost}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model,
          prompt: `${systemPrompt}\n\n${prompt}`,
          stream: false,
          options: { temperature }
        })
      });

      const data = res.json();
      generatedText = data.response;
    } else {
      return NextResponse.json({ error: 'Invalid provider' }, { status: 400 });
    }

    // Attempt to extract JSON from the text (handles objects, arrays, and fenced blocks)
    let parsedData = null;
    try {
      const fencedMatch = generatedText.match(/```json\n?([\s\S]*?)```/);
      const rawMatch = generatedText.match(/\[[\s\S]*\]|\{[\s\S]*\}/s);
      const jsonStr = fencedMatch ? fencedMatch[1] : rawMatch ? rawMatch[0] : null;
      if (jsonStr) parsedData = JSON.parse(jsonStr);
    } catch(e) {
      // Fallback
    }

    return NextResponse.json({ 
      text: generatedText,
      data: parsedData
    });

  } catch (error) {
    console.error('Generation Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
