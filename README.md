# Agent Job

Agente de IA para ayudarte a buscar trabajo IT, pensado para funcionar de manera local, sin necesidad de pasar por otro _harness_ como claude code, codex, opencode, etc.

Hecho con Nuxt 4, Tanstack/AI, Drizzle ORM, SQLite.

Puedes usar tanto modelos locales (ollama, llama.cpp), como servicios en la nube (OpenAI, Anthropic, Openrouter) y combinarlos para diferentes tareas.

## NOTAS

*Requiere Bun 1.3 o superior

Internamente usa el MCP de Apify para realizar la busqueda y extracción de ofertas. Por lo que es necesario tener una api key.

## Setup

Copia el .env.example y renombralo a .env y coloca tus api key de Apify y OpenAI O Anthropic (opcionalmente puedes usar una api OpenAI-Compatible), nombre de tu bd de sqlite (o usar el por defecto).

_Nota:_ Si usas un modelo local (ollama, llama.cpp), puedes colocar cualquier texto en NUXT_MODEL_API_KEY; los modelos se leen desde `{NUXT_BASE_URL}/models`.

---

Instala las dependencias:

```bash
bun install
```
Crea las tablas de la base de datos corriendo:

```bash
bun run db:generate
bun run db:migrate
```

Puedes correr el proyecto en desarrollo y verlo en `http://localhost:3000`

```bash
bun run dev
```

---

Tambien puedes correr el proyecto en producción con:

```bash
bun run build
```

Y correr el siguiente comando para visualizarlo en `http://localhost:3000`

```bash
bun run start
```
