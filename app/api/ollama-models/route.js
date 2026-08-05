import { NextResponse } from 'next/server';

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const host = searchParams.get('host') || 'http://localhost:11434';

  // Validate host to prevent SSRF — only allow http/https URLs
  let parsedHost;
  try {
    parsedHost = new URL(host);
    if (parsedHost.protocol !== 'http:' && parsedHost.protocol !== 'https:') {
      return NextResponse.json({ error: 'Invalid host protocol' }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: 'Invalid host URL' }, { status: 400 });
  }

  try {
    const res = await fetch(`${parsedHost.origin}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Ollama unreachable' }, { status: 502 });
    }

    const data = await res.json();
    // Ollama returns { models: [{ name, ... }] }
    const models = (data.models || []).map(m => m.name);
    return NextResponse.json({ models });
  } catch (err) {
    console.error('Ollama model fetch error:', err);
    return NextResponse.json({ error: 'Could not connect to Ollama', models: [] }, { status: 502 });
  }
}
