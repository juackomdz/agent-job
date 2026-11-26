import { getTailoredCv } from '#shared/drizzle/repository';
import { renderCvPdf } from '../../../ai/utils/pdf';

function fileSlug(value: string | null): string {
  return (
    (value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'cv'
  );
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Id inválido',
    });
  }

  const row = await getTailoredCv(id);

  if (!row) {
    throw createError({
      statusCode: 404,
      statusMessage: 'El CV adaptado no existe',
    });
  }

  const pdf = await renderCvPdf(row.data);
  const filename = `cv-${fileSlug(row.data.fullName)}.pdf`;

  setHeader(event, 'Content-Type', 'application/pdf');
  setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`);
  setHeader(event, 'Cache-Control', 'private, no-store');

  return pdf;
});
