import { randomUUID } from 'node:crypto';
import { and, desc, eq, like, or } from 'drizzle-orm';
import type { CvProfile } from '#shared/cvSchema';
import { cvProfiles, cvSkills, offerTable, tailoredCvs } from '../drizzle/schema';
import { useDb } from '../drizzle/db';

export async function saveCvProfile(profile: CvProfile) {
  const db = useDb();
  const id = randomUUID();
  const skills = [...new Set(profile.skills.map((s) => s.trim().toLowerCase()).filter(Boolean))];

  db.transaction((tx) => {
    // Los CV adaptados son derivados del perfil: si el perfil cambia, se regeneran.
    tx.delete(tailoredCvs).run();

    tx.insert(cvProfiles)
      .values({
        id,
        fullName: profile.fullName,
        email: profile.email,
        headline: profile.headline,
        location: profile.location,
        data: profile,
      })
      .run();

    if (skills.length) {
      tx.insert(cvSkills)
        .values(skills.map((skill) => ({ profileId: id, skill, id: randomUUID() })))
        .run();
    }
  });

  return id;
}

export async function getCvProfile() {
  return useDb().select().from(cvProfiles).orderBy(desc(cvProfiles.createdAt)).limit(1).get();
}

export async function getOfferById(id: number) {
  return useDb().select().from(offerTable).where(eq(offerTable.id, id)).get();
}

export async function searchOffers(query: string, limit = 5) {
  const db = useDb();
  const terms = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);

  const select = db
    .select({
      id: offerTable.id,
      title: offerTable.title,
      company: offerTable.company,
      match: offerTable.match,
      url: offerTable.url,
      description: offerTable.description,
    })
    .from(offerTable);

  const rows = terms.length
    ? await select
        .where(
          and(
            ...terms.map((term) => {
              const pattern = `%${term}%`;
              return or(like(offerTable.title, pattern), like(offerTable.company, pattern));
            }),
          ),
        )
        .orderBy(desc(offerTable.match), desc(offerTable.id))
        .limit(limit)
    : await select.orderBy(desc(offerTable.id)).limit(limit);

  return rows.map((row) => ({ ...row, description: row.description.slice(0, 300) }));
}

export interface TailoredCvInput {
  offerId: number;
  profileId: string;
  model: string | null;
  data: CvProfile;
  changes: string[];
  gaps: string[];
}

/** Crea o sobrescribe el CV adaptado de una oferta (un único CV por oferta). */
export async function saveTailoredCv(input: TailoredCvInput) {
  const now = new Date();
  const rows = await useDb()
    .insert(tailoredCvs)
    .values({
      id: randomUUID(),
      offerId: input.offerId,
      profileId: input.profileId,
      model: input.model,
      data: input.data,
      changes: input.changes,
      gaps: input.gaps,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: tailoredCvs.offerId,
      set: {
        profileId: input.profileId,
        model: input.model,
        data: input.data,
        changes: input.changes,
        gaps: input.gaps,
        updatedAt: now,
      },
    })
    .returning({ id: tailoredCvs.id });

  const row = rows[0];
  if (!row) throw new Error('No se pudo guardar el CV adaptado');
  return row.id;
}

export async function getTailoredCv(id: string) {
  return useDb().select().from(tailoredCvs).where(eq(tailoredCvs.id, id)).get();
}
