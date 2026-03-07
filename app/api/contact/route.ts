import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { z } from 'zod';
import { Resend } from 'resend';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildContactEmail } from '@/lib/email/contact-email-template';
import { buildAnimalDetailPath } from '@/lib/animal-routes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  animalId: z.number().int().positive(),
  eventType: z.enum(['lost', 'found']),
  locale: z.enum(['cs', 'en']).optional(),
  message: z.string().trim().max(4000).optional().default(''),
  pageUrl: z.string().trim().url().optional(),
  senderEmail: z.string().trim().email(),
  senderName: z.string().trim().max(200).optional().default(''),
  senderPhone: z.string().trim().max(50).optional().default(''),
});

export async function POST(req: Request) {
  try {
    const json = (await req.json()) as unknown;
    const parsed = requestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ details: parsed.error.flatten(), error: 'Invalid request' }, { status: 400 });
    }

    const { animalId, eventType, message, senderEmail, senderName, senderPhone, pageUrl, locale } = parsed.data;
    const emailLocale = locale ?? 'cs';

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('animal')
      .select('id,name,animal_type,event_type,email,city')
      .eq('id', animalId)
      .single();

    if (error) {
      console.error(error);
      return NextResponse.json({ error: 'Failed to load animal' }, { status: 500 });
    }

    const recipientEmail = (data?.email as string | null) ?? null;
    if (!recipientEmail) {
      return NextResponse.json({ error: 'Listing has no contact email' }, { status: 400 });
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;
    if (!resendApiKey || !fromEmail) {
      return NextResponse.json({ error: 'Resend not configured' }, { status: 500 });
    }

    const origin = (await headers()).get('origin') ?? '';
    const fallbackPath = buildAnimalDetailPath(emailLocale, {
      animal_type: (data?.animal_type as string | null) ?? 'other',
      city: (data?.city as string | null) ?? null,
      event_type: ((data?.event_type as 'lost' | 'found' | null) ?? eventType) as 'lost' | 'found',
      id: animalId,
      name: (data?.name as string | null) ?? null,
    });
    const fallbackUrl = origin ? `${origin}${fallbackPath}` : fallbackPath;
    const safePageUrl = pageUrl ?? fallbackUrl;

    const animalName = (data?.name as string | null) ?? null;
    const animalType = (data?.animal_type as string | null) ?? 'unknown';

    const { subject, text, html } = await buildContactEmail({
      animal: {
        id: animalId,
        name: animalName,
        animal_type: animalType,
      },
      eventType,
      locale: emailLocale,
      message,
      pageUrl: safePageUrl,
      sender: {
        email: senderEmail,
        name: senderName?.trim() ? senderName.trim() : undefined,
        phone: senderPhone?.trim() ? senderPhone.trim() : undefined,
      },
    });

    const resend = new Resend(resendApiKey);
    const { error: sendError } = await resend.emails.send({
      from: fromEmail,
      html,
      replyTo: senderEmail,
      subject,
      text,
      to: recipientEmail,
    });

    if (sendError) {
      console.error(sendError);
      return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
