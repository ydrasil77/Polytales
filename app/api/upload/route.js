import { NextResponse } from 'next/server';

export async function POST(req) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const idea = formData.get('idea');
    
    let storyText = '';

    if (file) {
      // In a real app we'd parse the PDF/EPUB. For now, we read text.
      storyText = await file.text();
    } else if (idea) {
      storyText = idea;
    } else {
      return NextResponse.json({ error: 'No story or idea provided' }, { status: 400 });
    }

    // Pass this text to the AI to extract characters and stats...
    // Return the response for the frontend Game Master Dashboard.
    
    return NextResponse.json({ 
      success: true, 
      snippet: storyText.substring(0, 500) + '...',
      status: 'Ready for AI character extraction' 
    });

  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Failed to process input' }, { status: 500 });
  }
}
