import { createRequire } from 'node:module';
import { buffer } from 'node:stream/consumers';
import PDFDocument from 'pdfkit';
import type { APIRoute } from 'astro';
import type { Lang } from '../../types';
import { creationDate } from '../../lib/build-info';
import { cvData } from '../../lib/cv';

export function getStaticPaths() {
  return (['en', 'pt'] as const).map((lang) => ({
    params: { file: 'francisco-knebel-' + lang },
    props: { lang },
  }));
}

const ink = '#191917';
const muted = '#52534d';
const accent = '#b8310b';
const margin = 44;
const resolve = createRequire(import.meta.url).resolve;

export const GET: APIRoute<{ lang: Lang }> = async ({ props, site }) => {
  const cv = cvData(props.lang, site!);
  const doc = new PDFDocument({
    size: 'A4',
    margin,
    lang: cv.lang,
    bufferPages: true,
    // PDFKit also derives the document ID from this timestamp.
    info: {
      Title: cv.name + ' | ' + cv.label,
      Author: cv.name,
      CreationDate: creationDate ?? new Date(),
    },
  });
  const bytes = buffer(doc);
  doc.registerFont('Body', resolve('@fontsource/geist/files/geist-latin-400-normal.woff'));
  doc.registerFont('Bold', resolve('@fontsource/geist/files/geist-latin-600-normal.woff'));
  const right = doc.page.width - margin;
  const width = right - margin;
  const bottom = doc.page.height - 57;

  function rule(y: number) {
    doc.moveTo(margin, y).lineTo(right, y).lineWidth(0.7).stroke('#cdcec8');
  }
  function side(text: string, y: number, link?: string) {
    doc.font('Body').fontSize(9.5).fillColor(muted);
    doc.text(text, right - doc.widthOfString(text), y, { lineBreak: false, link });
  }

  for (const [index, sections] of cv.pages.entries()) {
    if (index) doc.addPage();
    doc.font('Bold').fontSize(28).fillColor(ink).text(cv.name, margin, margin);
    side(cv.email, margin + 5, 'mailto:' + cv.email);
    side(cv.home.host, margin + 21, cv.home.href);
    doc
      .font('Body')
      .fontSize(12)
      .fillColor(muted)
      .text(cv.role + ' · ' + cv.location, margin, margin + 40);
    let y = margin + 82;
    for (const { heading, entries } of sections) {
      rule(y - 8);
      doc.font('Bold').fontSize(16).fillColor(accent).text(heading, margin, y);
      y = doc.y + 13;
      for (const { title, date, detail, href } of entries) {
        if (date) side(date, y + 1);
        doc
          .font('Bold')
          .fontSize(12)
          .fillColor(ink)
          .text(title.normalize('NFC'), margin, y, { width: width - (date ? 98 : 0), link: href });
        doc
          .font('Body')
          .fontSize(11)
          .fillColor(muted)
          .text(detail.normalize('NFC'), margin, doc.y + 4, { width, lineGap: 2.25 });
        y = doc.y + 19;
      }
      y += 14;
    }

    if (doc.bufferedPageRange().count !== index + 1 || doc.y > bottom - 15) {
      throw new Error(
        'CV exceeds the available page height (' + cv.lang + ', page ' + (index + 1) + ')',
      );
    }
    rule(bottom);
    const url = index === 0 ? new URL('cv/', cv.home) : cv.catalog;
    doc
      .font('Body')
      .fontSize(9.5)
      .fillColor(accent)
      .text(url.host + url.pathname, margin, bottom + 10, { link: url.href, lineBreak: false });
    side(index + 1 + ' / ' + cv.pages.length, bottom + 10);
  }
  doc.end();
  return new Response(new Uint8Array(await bytes), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Language': cv.lang },
  });
};
