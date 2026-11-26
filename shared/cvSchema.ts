import { z } from 'zod';

const yearMonth = z.string().nullable().describe('Formato YYYY-MM, o null si no aparece');

export const CvSchema = z.object({
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  location: z.string().nullable().describe('Ciudad y país'),
  headline: z.string().nullable().describe('Título profesional actual'),
  summary: z.string().nullable(),
  links: z.array(z.object({ label: z.string(), url: z.string() })),
  skills: z.array(z.string()).describe('Habilidades técnicas y blandas, una por elemento'),
  experience: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      startDate: yearMonth,
      endDate: yearMonth.describe('null si es el puesto actual'),
      isCurrent: z.boolean(),
      description: z.string().nullable(),
      achievements: z.array(z.string()),
    }),
  ),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string().nullable(),
      field: z.string().nullable(),
      startDate: yearMonth,
      endDate: yearMonth,
    }),
  ),
  languages: z.array(z.object({ name: z.string(), level: z.string().nullable() })),
  certifications: z.array(z.string()),
});

export type CvProfile = z.infer<typeof CvSchema>;

export const TailoredCvDraftSchema = z.object({
  headline: z.string().nullable().describe('Título profesional adaptado a la oferta, en español'),
  summary: z
    .string()
    .nullable()
    .describe('Resumen profesional de 3 a 4 líneas, en español, orientado a la oferta'),
  skills: z
    .array(z.string())
    .describe('Skills del CV reordenadas por relevancia para la oferta. No agregues skills nuevas'),
  experience: z.array(
    z.object({
      index: z
        .number()
        .int()
        .min(0)
        .describe('Índice exacto de la experiencia en el CV original (0 = la primera)'),
      description: z.string().nullable(),
      achievements: z.array(z.string()),
    }),
  ),
  changes: z
    .array(z.string())
    .describe('Cambios aplicados al CV, máximo 6 frases cortas en español'),
  gaps: z
    .array(z.string())
    .describe('Requisitos de la oferta que el CV no cubre, máximo 6, en español'),
});

export type TailoredCvDraft = z.infer<typeof TailoredCvDraftSchema>;
