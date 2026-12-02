import { test } from './utils/fixtures';
import { waitForHydration } from './utils/hydration';
import { expect } from 'e2e';

test.describe('CV adaptado (API)', { tags: ['smoke'] }, () => {
  test('POST /api/tailored-cvs valida el cuerpo, el CV y la oferta', async ({ app, db }) => {
    const invalid = await fetch(`${app.baseUrl}/api/tailored-cvs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offerId: 'no-es-un-id' }),
    });
    expect(invalid.status).toBe(400);

    const noCv = await fetch(`${app.baseUrl}/api/tailored-cvs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offerId: 1 }),
    });
    expect(noCv.status).toBe(409);

    db.seedCv();
    const noOffer = await fetch(`${app.baseUrl}/api/tailored-cvs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ offerId: 999 }),
    });
    expect(noOffer.status).toBe(404);
  });

  test('GET /api/tailored-cvs/:id/pdf devuelve un PDF', async ({ app, db }) => {
    db.seedOffers([{ title: 'Oferta PDF', company: 'ACME', match: 95 }]);
    const { id } = db.seedTailoredCv(1);

    const response = await fetch(`${app.baseUrl}/api/tailored-cvs/${id}/pdf`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/pdf');
    expect(response.headers.get('content-disposition')).toContain('cv-ada-lovelace.pdf');

    const pdf = Buffer.from(await response.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
    // La fuente Roboto va embebida en el PDF.
    expect(pdf.toString('latin1')).toContain('Roboto');
  });

  test('GET /api/tailored-cvs/:id/pdf devuelve 404 si no existe', async ({ app }) => {
    const response = await fetch(
      `${app.baseUrl}/api/tailored-cvs/00000000-0000-0000-0000-000000000000/pdf`,
    );
    expect(response.status).toBe(404);
  });
});

test.describe('CV adaptado (UI)', { tags: ['smoke'] }, () => {
  test('la tabla muestra el PDF y permite generar o regenerar', async ({
    app,
    screen,
    browser,
    db,
  }) => {
    db.seedOffers([
      { title: 'Oferta con CV', company: 'ACME', match: 90 },
      { title: 'Oferta sin CV', company: 'Beta', match: 80 },
    ]);
    const { id } = db.seedTailoredCv(1);

    await app.open('/ofertas');
    await waitForHydration(browser);

    const download = screen.getByRole('link', 'Descargar CV adaptado para Oferta con CV');
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute('href', `/api/tailored-cvs/${id}/pdf`);
    await expect(
      screen.getByRole('button', 'Regenerar CV adaptado para Oferta con CV'),
    ).toBeVisible();

    await browser.route('**/api/tailored-cvs', (route) =>
      route.fulfill({ status: 200, json: { id: 'cv-generado' } }),
    );

    await screen.getByRole('button', 'Generar CV adaptado para Oferta sin CV').tap();

    const generated = screen.getByRole('link', 'Descargar CV adaptado para Oferta sin CV');
    await expect(generated).toBeVisible();
    await expect(generated).toHaveAttribute('href', '/api/tailored-cvs/cv-generado/pdf');
  });

  test('muestra el error de la API en la fila', async ({ app, screen, browser, db }) => {
    db.seedOffers([{ title: 'Oferta sin CV', company: 'Beta', match: 80 }]);

    await browser.route('**/api/tailored-cvs', (route) =>
      route.fulfill({
        status: 409,
        json: {
          statusCode: 409,
          statusMessage: 'Sube tu CV antes de generar un CV adaptado',
        },
      }),
    );

    await app.open('/ofertas');
    await waitForHydration(browser);
    await screen.getByRole('button', 'Generar CV adaptado para Oferta sin CV').tap();

    await expect(screen.getByText('Sube tu CV antes de generar un CV adaptado')).toBeVisible();
  });
});

test.describe('CV adaptado (modelo real)', { tags: ['live'] }, () => {
  test(
    'genera, regenera y descarga el PDF desde la tabla',
    { timeout: 360_000 },
    async ({ app, screen, browser, db }) => {
      db.seedOffers([
        {
          title: 'Desarrollador Full Stack',
          company: 'ACME',
          match: 90,
          description: 'Buscamos TypeScript, Vue y Node.js para construir productos web.',
        },
      ]);
      db.seedCv({
        skills: ['TypeScript', 'Vue', 'Node.js'],
        experience: [
          {
            company: 'Beta',
            title: 'Desarrolladora Full Stack',
            startDate: '2020-01',
            isCurrent: true,
            description: 'Desarrollo de aplicaciones web con Vue y Node.js.',
            achievements: ['Implementé pruebas automatizadas para el equipo'],
          },
        ],
      });

      await app.open('/ofertas');
      await waitForHydration(browser);
      await screen.getByRole('button', 'Generar CV adaptado para Desarrollador Full Stack').tap();

      const download = screen.getByRole(
        'link',
        'Descargar CV adaptado para Desarrollador Full Stack',
      );
      await expect(download).toBeVisible({ timeout: 300_000 });
      const firstHref = await download.getAttribute('href');
      expect(firstHref).toMatch(/^\/api\/tailored-cvs\/.+\/pdf$/);

      const regenerate = screen.getByRole(
        'button',
        'Regenerar CV adaptado para Desarrollador Full Stack',
      );
      await regenerate.tap();
      await expect(regenerate).toBeEnabled({ timeout: 300_000 });
      await expect(download).toHaveAttribute('href', firstHref!);

      const response = await fetch(`${app.baseUrl}${firstHref}`);
      expect(response.status).toBe(200);
      const pdf = Buffer.from(await response.arrayBuffer());
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    },
  );

  test(
    'genera el CV adaptado desde el chat',
    { timeout: 360_000 },
    async ({ app, screen, browser, db }) => {
      db.seedOffers([
        {
          title: 'Backend Node.js',
          company: 'ACME',
          match: 88,
          description: 'Node.js, TypeScript y PostgreSQL para APIs.',
        },
      ]);
      db.seedCv({ skills: ['TypeScript', 'Node.js', 'PostgreSQL'] });

      await app.open('/chat');
      await waitForHydration(browser);
      await screen
        .getByPlaceholder('Escribe un mensaje…')
        .fill('Adapta mi CV a la oferta Backend Node.js de ACME');
      await screen.getByRole('button', 'Enviar').tap();

      const card = screen.getByTestId('tailored-cv-card');
      await expect(card).toBeVisible({ timeout: 300_000 });
      await expect(card).toContainText('Backend Node.js');
    },
  );
});
