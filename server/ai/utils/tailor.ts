import { chat, type AnyTextAdapter } from '@tanstack/ai';
import { TailoredCvDraftSchema, type CvProfile, type TailoredCvDraft } from '#shared/cvSchema';
import { getCvProfile, getOfferById, saveTailoredCv } from '#shared/drizzle/repository';

const SYSTEM_PROMPT = `Eres un redactor de CV en español. Adaptas un CV existente a una oferta de trabajo sin inventar información. Devuelves únicamente el JSON que pide el schema.`;

const SENIORITY_PATTERN =
  /\b(senior|sr\.?|lead|principal|staff|head|jefe|jefa|l[ií]der|arquitect[oa])\b/i;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function cleanText(value: string | null | undefined, max = 2000): string | null {
  if (!value) return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, max) : null;
}

function numbersOf(value: string | null | undefined): Set<string> {
  return new Set((value ?? '').match(/\d+(?:[.,]\d+)?/g) ?? []);
}

/** Rechaza textos que agregan cifras (años, porcentajes, métricas) que no estaban en el original. */
function keepsNumbers(
  original: string | null | undefined,
  rewritten: string | null | undefined,
): boolean {
  if (!rewritten) return true;
  const allowed = numbersOf(original);
  return [...numbersOf(rewritten)].every((number) => allowed.has(number));
}

/** Rechaza un headline que sube el seniority sin respaldo en el CV. */
function keepsSeniority(
  original: string | null | undefined,
  rewritten: string | null | undefined,
): boolean {
  if (!rewritten) return true;
  if (!SENIORITY_PATTERN.test(rewritten)) return true;
  return SENIORITY_PATTERN.test(original ?? '');
}

function normalizeList(values: string[], max: number): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].slice(0, max);
}

function formatPeriod(item: CvProfile['experience'][number]): string {
  const from = item.startDate ?? 'sin fecha';
  const to = item.isCurrent ? 'actual' : (item.endDate ?? 'sin fecha');
  return `${from} a ${to}`;
}

function buildPrompt(
  profile: CvProfile,
  offer: NonNullable<Awaited<ReturnType<typeof getOfferById>>>,
): string {
  const experience = profile.experience
    .map((item, index) => `${index}. ${item.title} — ${item.company} (${formatPeriod(item)})`)
    .join('\n');

  return `Adapta este CV a la oferta. Devuelve únicamente el JSON del schema.

## Reglas
- Escribe todo en español.
- No inventes skills, empresas, cargos, fechas, títulos, certificaciones ni logros. Usa solo el CV.
- Puedes reordenar las skills y reescribir el resumen y los logros con el vocabulario de la oferta, pero solo si el CV lo respalda.
- Conserva todas las cifras reales. No agregues años de experiencia, porcentajes ni métricas nuevas.
- No subas el seniority ni cambies el cargo si el CV no lo respalda.
- No omitas experiencias: devuelve un elemento por cada índice de la lista.
- changes: máximo 6 frases cortas explicando qué ajustaste.
- gaps: máximo 6 requisitos importantes de la oferta que el CV no cubre. No los agregues como skills.

## Experiencias del CV (índice, cargo, empresa, período)
${experience || 'Sin experiencias registradas.'}

## Oferta
Título: ${offer.title}
Empresa: ${offer.company}
URL: ${offer.url}
Descripción:
${offer.description}

## CV actual (JSON)
${JSON.stringify(profile, null, 2)}`;
}

export async function loadTailorContext(offerId: number) {
  const profileRow = await getCvProfile();
  if (!profileRow) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Sube tu CV antes de generar un CV adaptado',
    });
  }

  const offer = await getOfferById(offerId);
  if (!offer) {
    throw createError({
      statusCode: 404,
      statusMessage: 'La oferta no existe',
    });
  }

  return { profileRow, offer };
}

/**
 * Fusiona la propuesta del modelo con el perfil real: los hechos (contacto,
 * empresas, cargos, fechas, educación) siempre salen de la base de datos.
 */
export function mergeTailoredCv(profile: CvProfile, draft: TailoredCvDraft): CvProfile {
  const originalSkills = new Map(profile.skills.map((skill) => [normalize(skill), skill]));
  const filteredSkills: string[] = [];

  // Las skills del draft se filtran a las que ya existen; no se agregan nuevas.
  for (const skill of draft.skills) {
    const match = originalSkills.get(normalize(skill));
    if (match && !filteredSkills.includes(match)) filteredSkills.push(match);
  }
  const skills = filteredSkills.length ? filteredSkills : [...profile.skills];

  const headlineDraft = cleanText(draft.headline, 160);
  const headline =
    keepsSeniority(profile.headline, headlineDraft) && keepsNumbers(profile.headline, headlineDraft)
      ? (headlineDraft ?? profile.headline)
      : profile.headline;

  const summaryDraft = cleanText(draft.summary, 1200);
  const summary = keepsNumbers(profile.summary, summaryDraft)
    ? (summaryDraft ?? profile.summary)
    : profile.summary;

  const byIndex = new Map(draft.experience.map((item) => [item.index, item]));
  const experience = profile.experience.map((item, index) => {
    const rewritten = byIndex.get(index);
    if (!rewritten) return item;

    const descriptionDraft = cleanText(rewritten.description, 1200);
    const description = keepsNumbers(item.description, descriptionDraft)
      ? (descriptionDraft ?? item.description)
      : item.description;

    const achievements = rewritten.achievements
      .map((achievement) => cleanText(achievement, 400))
      .filter((achievement): achievement is string => Boolean(achievement));
    const originalText = [item.description, ...item.achievements].filter(Boolean).join('\n');
    const nextAchievements =
      achievements.length && keepsNumbers(originalText, achievements.join('\n'))
        ? achievements
        : item.achievements;

    return { ...item, description, achievements: nextAchievements };
  });

  return { ...profile, headline, summary, skills, experience };
}

export interface TailorCvOptions {
  offerId: number;
  adapter: AnyTextAdapter;
  modelId?: string | null;
  context?: Awaited<ReturnType<typeof loadTailorContext>>;
}

export async function tailorCv({ offerId, adapter, modelId, context }: TailorCvOptions) {
  const { profileRow, offer } = context ?? (await loadTailorContext(offerId));
  const profile = profileRow.data;

  let draft: TailoredCvDraft;
  try {
    draft = await chat({
      threadId: `tailor-cv-${offerId}`,
      stream: false,
      adapter,
      systemPrompts: [SYSTEM_PROMPT],
      outputSchema: TailoredCvDraftSchema,
      messages: [{ role: 'user', content: buildPrompt(profile, offer) }],
    });
  } catch (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `No se pudo generar el CV adaptado: ${errorMessage(error)}`,
    });
  }

  const changes = normalizeList(draft.changes, 6);
  const gaps = normalizeList(draft.gaps, 6);
  const data = mergeTailoredCv(profile, draft);

  const id = await saveTailoredCv({
    offerId,
    profileId: profileRow.id,
    model: modelId ?? null,
    data,
    changes,
    gaps,
  });

  return { id, changes, gaps, offer };
}
