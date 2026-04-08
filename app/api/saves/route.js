import { NextResponse } from 'next/server';
import prisma from '../../../lib/prisma';

export async function POST(req) {
  try {
    const { id, gameId, title, currentNode, history, lastNodeText, turnCount } = await req.json();
    
    if (id) {
       // Update existing session
       const save = await prisma.save.update({
         where: { id },
         data: {
           currentNode,
           history,
           lastNodeText,
           turnCount: turnCount || 0
         }
       });
       return NextResponse.json({ save });
    } else {
       // Create new session
       const save = await prisma.save.create({
         data: {
           gameId,
           title: title || 'New Journey',
           currentNode,
           history,
           lastNodeText,
           turnCount: turnCount || 0
         }
       });
       return NextResponse.json({ save });
    }

  } catch (error) {
    console.error('Save session error:', error);
    return NextResponse.json({ error: 'Failed to persist session' }, { status: 500 });
  }
}
