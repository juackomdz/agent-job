import { resolveAdapter } from '../ai/utils/providers';
import { loadTailorContext, tailorCv } from '../ai/utils/tailor';

export default defineEventHandler(async (event) => {
  const body = await readBody<{ offerId?: unknown; model?: unknown }>(event);
  const offerId = Number(body?.offerId);

  if (!Number.isInteger(offerId) || offerId <= 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'offerId inválido',
    });
  }

  const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : null;

  // Valida CV y oferta antes de exigir un modelo disponible.
  const context = await loadTailorContext(offerId);
  const adapter = await resolveAdapter(model);
  const result = await tailorCv({ offerId, adapter, modelId: model, context });

  return {
    id: result.id,
    offer: {
      id: result.offer.id,
      title: result.offer.title,
      company: result.offer.company,
      url: result.offer.url,
    },
    changes: result.changes,
    gaps: result.gaps,
  };
});
