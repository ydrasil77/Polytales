import { NextResponse } from 'next/server';
import prisma from '../../../lib/prisma';

export async function GET() {
  try {
    const adventures = await prisma.game.findMany({
      include: {
        saves: {
          orderBy: { updatedAt: 'desc' }
        },
        _count: {
          select: { saves: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    return NextResponse.json({ adventures });
  } catch (error) {
    console.error('Fetch adventures error:', error);
    return NextResponse.json({ error: 'Failed to fetch adventures' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { title, originalText, language, version, imagePath, snippet } = await req.json();
    
    const adventure = await prisma.game.create({
      data: {
        title,
        originalText,
        language: language || 'en',
        version: version || 'adult',
        imagePath,
        snippet
      }
    });
    
    return NextResponse.json({ adventure });
  } catch (error) {
    console.error('Create adventure error:', error);
    return NextResponse.json({ error: 'Failed to create adventure' }, { status: 500 });
  }
}
