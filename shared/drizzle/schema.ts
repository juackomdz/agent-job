import { int, sqliteTable, text, index, primaryKey } from 'drizzle-orm/sqlite-core';
import { type CvProfile } from '#shared/cvSchema';

export const offerTable = sqliteTable('offers', {
  id: int().primaryKey({ autoIncrement: true }),
  title: text({ length: 100 }).notNull(),
  description: text().notNull(),
  company: text().notNull(),
  match: int(),
  url: text().notNull().unique(),
  createdAt: int('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const cvProfiles = sqliteTable('cv_profiles', {
  id: text('id').primaryKey(),
  createdAt: int('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  fullName: text('full_name'),
  email: text('email'),
  headline: text('headline'),
  location: text('location'),
  data: text('data', { mode: 'json' }).$type<CvProfile>().notNull(),
});

export const cvSkills = sqliteTable(
  'cv_skills',
  {
    id: text().primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => cvProfiles.id, { onDelete: 'cascade' }),
    skill: text('skill').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.skill] }),
    index('cv_skills_skill_idx').on(t.skill),
  ],
);

export const tailoredCvs = sqliteTable('tailored_cvs', {
  id: text().primaryKey(),
  offerId: int('offer_id')
    .notNull()
    .unique()
    .references(() => offerTable.id, { onDelete: 'cascade' }),
  profileId: text('profile_id')
    .notNull()
    .references(() => cvProfiles.id, { onDelete: 'cascade' }),
  model: text(),
  data: text('data', { mode: 'json' }).$type<CvProfile>().notNull(),
  changes: text('changes', { mode: 'json' }).$type<string[]>().notNull(),
  gaps: text('gaps', { mode: 'json' }).$type<string[]>().notNull(),
  createdAt: int('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: int('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});
