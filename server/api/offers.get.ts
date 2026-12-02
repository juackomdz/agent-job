import { desc, eq } from 'drizzle-orm';
import { useDb } from '#shared/drizzle/db';
import { offerTable, tailoredCvs } from '#shared/drizzle/schema';

export default defineEventHandler(async (event) => {
  try {
    const rawLimit = Number(getQuery(event).limit);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : undefined;
    const db = useDb();

    const query = db
      .select({
        id: offerTable.id,
        title: offerTable.title,
        description: offerTable.description,
        company: offerTable.company,
        match: offerTable.match,
        url: offerTable.url,
        createdAt: offerTable.createdAt,
        tailoredCvId: tailoredCvs.id,
      })
      .from(offerTable)
      .leftJoin(tailoredCvs, eq(tailoredCvs.offerId, offerTable.id))
      .orderBy(desc(offerTable.id));

    const rows = limit === undefined ? await query : await query.limit(limit);

    return { offers: rows };
  } catch (error) {
    throw createError({
      statusCode: 500,
      message: `error: ${error}`,
    });
  }
});
