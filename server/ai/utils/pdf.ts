import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { CvProfile } from '#shared/cvSchema';

const require = createRequire(import.meta.url);

interface PdfMakeDocument {
  getBuffer(): Promise<Buffer>;
}

interface PdfMakeInstance {
  addFonts(fonts: Record<string, Record<string, string | Buffer>>): void;
  setUrlAccessPolicy(policy: (url: string) => boolean): void;
  setLocalAccessPolicy(policy: (path: string) => boolean): void;
  createPdf(docDefinition: unknown): PdfMakeDocument;
}

const FONT_FILES = {
  normal: 'Roboto-Regular.ttf',
  bold: 'Roboto-Medium.ttf',
  italics: 'Roboto-Italic.ttf',
  bolditalics: 'Roboto-MediumItalic.ttf',
} as const;

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const LABELS = {
  summary: 'Resumen',
  skills: 'Habilidades',
  experience: 'Experiencia',
  education: 'Educación',
  languages: 'Idiomas',
  certifications: 'Certificaciones',
  current: 'Actual',
};

type PdfNode = Record<string, unknown>;

let pdfMakePromise: Promise<PdfMakeInstance> | null = null;

function toBuffer(value: unknown): Buffer | null {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  if (typeof value === 'string' && value) return Buffer.from(value, 'base64');
  return null;
}

async function readFontFromPackage(file: string): Promise<Buffer | null> {
  try {
    const packageJson = require.resolve('pdfmake/package.json');
    return await readFile(join(dirname(packageJson), 'fonts', 'Roboto', file));
  } catch {
    return null;
  }
}

async function readFont(file: string): Promise<Buffer> {
  const raw = await useStorage('assets:server').getItemRaw(`fonts/roboto/${file}`);
  const fromAssets = toBuffer(raw);
  if (fromAssets) return fromAssets;

  // En dev puede no haberse ejecutado el postinstall: usa las fuentes del paquete.
  const fromPackage = await readFontFromPackage(file);
  if (fromPackage) return fromPackage;

  throw new Error(`Falta la fuente ${file}. Ejecuta pnpm install para copiar Roboto.`);
}

async function loadPdfMake(): Promise<PdfMakeInstance> {
  const loaded = (await import('pdfmake')) as unknown as PdfMakeInstance & {
    default?: PdfMakeInstance;
  };
  const pdfmake = loaded.default ?? loaded;

  if (!pdfmake || typeof pdfmake.addFonts !== 'function') {
    throw new Error('No se pudo cargar pdfmake');
  }

  const [normal, bold, italics, bolditalics] = await Promise.all([
    readFont(FONT_FILES.normal),
    readFont(FONT_FILES.bold),
    readFont(FONT_FILES.italics),
    readFont(FONT_FILES.bolditalics),
  ]);

  pdfmake.addFonts({ Roboto: { normal, bold, italics, bolditalics } });
  // El CV no necesita recursos externos: bloqueamos URLs y archivos locales.
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy(() => false);

  return pdfmake;
}

async function getPdfMake(): Promise<PdfMakeInstance> {
  if (!pdfMakePromise) {
    pdfMakePromise = loadPdfMake().catch((error) => {
      pdfMakePromise = null;
      throw error;
    });
  }
  return pdfMakePromise;
}

function clean(value: string | null | undefined, max = 2000): string {
  if (!value) return '';
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

function formatMonth(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!match) return clean(value, 20);

  const year = match[1] ?? '';
  const month = Number(match[2]);
  const label = MONTHS[month - 1];
  return label ? `${label} ${year}` : year;
}

function formatRange(
  start: string | null | undefined,
  end: string | null | undefined,
  isCurrent: boolean,
): string {
  const from = formatMonth(start);
  const to = isCurrent ? LABELS.current : formatMonth(end);
  if (from && to) return `${from} – ${to}`;
  return from || to;
}

function sectionTitle(title: string): PdfNode {
  return {
    stack: [
      {
        text: title.toUpperCase(),
        bold: true,
        fontSize: 9,
        color: '#111111',
        margin: [0, 12, 0, 3],
      },
      {
        canvas: [
          { type: 'line', x1: 0, y1: 0, x2: 499, y2: 0, lineWidth: 0.5, lineColor: '#cccccc' },
        ],
      },
    ],
    unbreakable: true,
  };
}

function experienceBlock(item: CvProfile['experience'][number]): PdfNode {
  const heading = [clean(item.title, 120), clean(item.company, 120)].filter(Boolean).join(' — ');
  const dates = formatRange(item.startDate, item.endDate, item.isCurrent);
  const description = clean(item.description, 1200);
  const achievements = item.achievements
    .map((achievement) => clean(achievement, 400))
    .filter(Boolean);

  const stack: PdfNode[] = [
    {
      columns: [
        { text: heading, bold: true, width: '*' },
        ...(dates ? [{ text: dates, alignment: 'right', color: '#555555', width: 'auto' }] : []),
      ],
      columnGap: 8,
    },
  ];

  if (description) stack.push({ text: description, margin: [0, 2, 0, 0] });
  if (achievements.length) stack.push({ ul: achievements, margin: [0, 2, 0, 0] });

  return { stack, margin: [0, 0, 0, 8] };
}

function educationBlock(item: CvProfile['education'][number]): PdfNode {
  const degree = [clean(item.degree, 120), clean(item.field, 120)].filter(Boolean).join(', ');
  const institution = clean(item.institution, 120);
  const heading = degree ? [degree, institution].filter(Boolean).join(' — ') : institution;
  const dates = formatRange(item.startDate, item.endDate, false);

  return {
    columns: [
      { text: heading, width: '*' },
      ...(dates ? [{ text: dates, alignment: 'right', color: '#555555', width: 'auto' }] : []),
    ],
    columnGap: 8,
    margin: [0, 0, 0, 4],
  };
}

export async function renderCvPdf(profile: CvProfile): Promise<Buffer> {
  const pdfmake = await getPdfMake();
  const content: PdfNode[] = [];

  const rawName = clean(profile.fullName, 120);
  const fullName = rawName || 'Curriculum Vitae';
  const headline = clean(profile.headline, 160);
  const contact = [
    clean(profile.email, 120),
    clean(profile.phone, 60),
    clean(profile.location, 120),
  ]
    .filter(Boolean)
    .join(' · ');
  const links = profile.links
    .map((link) => ({
      label: clean(link.label, 80) || clean(link.url, 200),
      url: clean(link.url, 500),
    }))
    .filter((link) => link.url);

  content.push({
    stack: [
      { text: fullName, fontSize: 20, bold: true },
      ...(headline
        ? [{ text: headline, fontSize: 11, color: '#444444', margin: [0, 2, 0, 0] }]
        : []),
      ...(contact ? [{ text: contact, fontSize: 9, color: '#555555', margin: [0, 4, 0, 0] }] : []),
      ...(links.length
        ? [
            {
              text: links.flatMap((link, index) => [
                ...(index ? [{ text: ' · ' }] : []),
                { text: link.label, link: link.url, color: '#1d4ed8' },
              ]),
              fontSize: 9,
              margin: [0, 2, 0, 0],
            },
          ]
        : []),
    ],
    margin: [0, 0, 0, 8],
  });

  const summary = clean(profile.summary, 1200);
  if (summary) content.push(sectionTitle(LABELS.summary), { text: summary });

  const skills = profile.skills.map((skill) => clean(skill, 80)).filter(Boolean);
  if (skills.length) content.push(sectionTitle(LABELS.skills), { text: skills.join(' · ') });

  const experience = profile.experience.filter(
    (item) => clean(item.title, 120) || clean(item.company, 120),
  );
  if (experience.length) {
    content.push(sectionTitle(LABELS.experience), ...experience.map(experienceBlock));
  }

  const education = profile.education.filter(
    (item) => clean(item.institution, 120) || clean(item.degree, 120),
  );
  if (education.length) {
    content.push(sectionTitle(LABELS.education), ...education.map(educationBlock));
  }

  const languages = profile.languages
    .map((language) =>
      [clean(language.name, 80), clean(language.level, 80)].filter(Boolean).join(' — '),
    )
    .filter(Boolean)
    .join(' · ');
  if (languages) content.push(sectionTitle(LABELS.languages), { text: languages });

  const certifications = profile.certifications
    .map((certification) => clean(certification, 200))
    .filter(Boolean);
  if (certifications.length) {
    content.push(sectionTitle(LABELS.certifications), { ul: certifications });
  }

  const docDefinition = {
    pageSize: 'A4',
    pageMargins: [48, 48, 48, 48],
    defaultStyle: {
      font: 'Roboto',
      fontSize: 10,
      lineHeight: 1.25,
      color: '#222222',
    },
    info: {
      title: rawName ? `CV — ${rawName}` : 'Curriculum Vitae',
      ...(rawName ? { author: rawName } : {}),
      subject: 'Curriculum Vitae',
      ...(profile.skills.length ? { keywords: profile.skills.slice(0, 12).join(', ') } : {}),
    },
    content,
    footer: (currentPage: number, pageCount: number) => ({
      text: `${currentPage} / ${pageCount}`,
      alignment: 'right',
      fontSize: 8,
      color: '#888888',
      margin: [48, 0, 48, 0],
    }),
  };

  const buffer = await pdfmake.createPdf(docDefinition).getBuffer();
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
}
