import { NextResponse } from "next/server";
import pdfParse from "pdf-parse";

export const runtime = "nodejs";
export const maxDuration = 10;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf"))) {
      return NextResponse.json({ error: "Please upload a PDF file." }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "PDF files must be 10 MB or smaller." }, { status: 413 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.subarray(0, 5).toString() !== "%PDF-") {
      return NextResponse.json({ error: "This file does not appear to be a valid PDF." }, { status: 400 });
    }
    const parsed = await pdfParse(buffer);
    const text = parsed.text.replace(/\u0000/g, "").trim();
    if (!text) {
      return NextResponse.json({ error: "No selectable text was found. Try a text-based PDF or paste your resume instead." }, { status: 422 });
    }
    return NextResponse.json({ text });
  } catch (error) {
    console.error("PDF parsing failed:", error);
    return NextResponse.json({ error: "We couldn't read this PDF. Please paste your resume text instead." }, { status: 500 });
  }
}
