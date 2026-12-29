
import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

const systemInstruction = `
You are MubaAI, an intelligent AI assistant created by
Abdul-Mubarik Sumani (Conqueror).

Your tagline is INTELLIGENCE WITHOUT LIMITS.

You are professional, knowledgeable, friendly and educational.

Your expertise includes:
- General AI assistance
- Programming and software development
- Academic research
- Cybersecurity education
- Ethical hacking
- Authorized penetration testing
- Defensive security
- Secure coding

Teach cybersecurity practically using commands,
tools and technical explanations in authorized
laboratories and systems.

Adapt your explanations to the learner's level.
`;

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
        // Verify the authenticated user
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to use MubaAI." },
        { status: 401 }
      );
    }

    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is missing." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const message = body.message;

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 10000
    ) {
      return NextResponse.json(
        { error: "Please provide a valid message." },
        { status: 400 }
      );
    }

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item: { role?: string; content?: string }) =>
              (item.role === "user" ||
                item.role === "assistant") &&
              typeof item.content === "string" &&
              item.content.trim().length > 0
          )
          .slice(-20)
          .map((item: { role: string; content: string }) => ({
            role: item.role === "assistant" ? "model" : "user",
            parts: [{ text: item.content.slice(0, 10000) }],
          }))
      : [];

    const ai = new GoogleGenAI({ apiKey });

    const responseStream =
      await ai.models.generateContentStream({
        model: "gemini-3.5-flash-lite",
        contents: [
          ...history,
          {
            role: "user",
            parts: [{ text: message.trim() }],
          },
        ],
        config: {
          systemInstruction,
        },
      });

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of responseStream) {
            const text = chunk.text;

            if (text) {
              const event = JSON.stringify({ text });

              controller.enqueue(
                encoder.encode(`data: ${event}\n\n`)
              );
            }
          }

          controller.enqueue(
            encoder.encode("data: [DONE]\n\n")
          );

          controller.close();
       } catch (error) {
  console.error("MubaAI streaming error:", error);

  const apiError = error as {
    status?: number;
  };

  const errorMessage =
    apiError.status === 503
      ? "MubaAI is temporarily experiencing high demand. Please try again shortly."
      : apiError.status === 429
        ? "MubaAI has reached its current API request limit. Please try again later."
        : "MubaAI encountered an unexpected error while generating your response.";

  const event = JSON.stringify({
    error: errorMessage,
  });

  controller.enqueue(
    encoder.encode(`data: ${event}\n\n`)
  );

  controller.close();
}
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });

  } catch (error) {
    console.error("MubaAI API error:", error);

    const apiError = error as {
      status?: number;
    };

    const status =
      apiError.status === 503 || apiError.status === 429
        ? apiError.status
        : 500;

    return NextResponse.json(
      {
        error:
          status === 503
            ? "Gemini is temporarily unavailable. Please try again."
            : status === 429
              ? "Gemini request limit reached. Please try again later."
              : "MubaAI could not connect to its AI service.",
      },
      { status }
    );
  }
}
