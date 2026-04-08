import { NextResponse } from 'next/server';
import prisma from '../../../lib/prisma';
import fs from 'fs';
import path from 'path';

export async function POST(req) {
  try {
    const formData = await req.formData();
    const tag = formData.get('tag'); // e.g. "rain", "footsteps"
    const file = formData.get('file');

    if (!tag || !file) {
      return NextResponse.json({ error: 'Missing tag or file' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    
    // Save to public/sounds directory
    const publicDir = path.join(process.cwd(), 'public', 'sounds');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }
    
    // Create a safe filename
    const ext = file.name.split('.').pop();
    const safeFilename = `${tag.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.${ext}`;
    const filePath = path.join(publicDir, safeFilename);
    const dbPath = `/sounds/${safeFilename}`;

    fs.writeFileSync(filePath, buffer);

    // Save to SQLite via Prisma (upsert so re-uploading same tag replaces the file)
    const sound = await prisma.soundEffect.upsert({
      where: { tag: tag.toLowerCase() },
      update: { filePath: dbPath },
      create: { tag: tag.toLowerCase(), filePath: dbPath },
    });

    return NextResponse.json({ success: true, sound });

  } catch (error) {
    console.error('Sound Upload Error:', error);
    return NextResponse.json({ error: 'Failed to upload sound' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const sounds = await prisma.soundEffect.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json({ sounds });
  } catch (error) {
    console.error('Sound Fetch Error:', error);
    return NextResponse.json({ error: 'Failed to fetch sounds' }, { status: 500 });
  }
}
