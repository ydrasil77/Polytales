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

export async function PATCH(req) {
  try {
    const { id, soundTags } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'Missing adventure id' }, { status: 400 });
    }

    const adventure = await prisma.game.update({
      where: { id },
      data: {
        soundTags: JSON.stringify(soundTags || [])
      }
    });

    return NextResponse.json({ adventure });
  } catch (error) {
    console.error('Update adventure error:', error);
    return NextResponse.json({ error: 'Failed to update adventure' }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing adventure id' }, { status: 400 });
    }

    // Delete all saves first (no cascade in SQLite)
    await prisma.save.deleteMany({ where: { gameId: id } });
    await prisma.character.deleteMany({ where: { gameId: id } });
    await prisma.game.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete adventure error:', error);
    return NextResponse.json({ error: 'Failed to delete adventure' }, { status: 500 });
  }
}

