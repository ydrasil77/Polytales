import { NextResponse } from 'next/server';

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
      const res = await fetch('https://api.requesty.ai/v1/chat/completions', {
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

      const data = await res.json();
      generatedText = data.choices[0].message.content;

    } else if (provider === 'ollama') {
      // Local Ollama instance
      const ollamaHost = clientOllamaHost || process.env.OLLAMA_HOST || 'http://localhost:11434';
      
      const res = await fetch(`${ollamaHost}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: model,
          prompt: `${systemPrompt}\n\n${prompt}`,
          stream: false,
          options: {
            temperature
          }
        })
      });

      const data = await res.json();
      generatedText = data.response;
    } else {
      return NextResponse.json({ error: 'Invalid provider' }, { status: 400 });
    }

    // Attempt to extract JSON from the text, as our frontend expects structured data for characters/stats
    let parsedData = null;
    try {
      // Find JSON block if it's wrapped in markdown
      const jsonMatch = generatedText.match(/```json\n([\s\S]*?)```/) || generatedText.match(/{[\s\S]*}/);
      if (jsonMatch) {
         parsedData = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      }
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
