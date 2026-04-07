# Tilla Seaports Integration

A full-stack integration project that syncs seaport data from Azure Blob Storage into a PostgreSQL database and exposes it via a GraphQL API with a React dashboard.

---

## Tech Stack

- **Backend**: NestJS + GraphQL (Apollo)
- **Database**: PostgreSQL + Prisma ORM
- **Frontend**: React + Vite + TailwindCSS + Apollo Client
- **Infrastructure**: Docker + Docker Compose

---

## Architecture Overview

```
Azure Blob Storage (xlsx / json)
        │
        ▼
   ETL Service (NestJS)
   - Downloads blobs on startup
   - Transforms & validates each row
   - Upserts into PostgreSQL via Prisma
        │
        ▼
   PostgreSQL (Seaports table)
        │
        ▼
   GraphQL API (NestJS / Apollo)
        │
        ▼
   React Dashboard (Vite)
```

The ETL runs automatically on backend startup. Every time the backend boots, it pulls the latest files from the Azure container and upserts the data — meaning re-running always stays in sync with the source.

---

## Prerequisites

- [Docker](https://www.docker.com/) and Docker Compose installed
- That's it — everything else runs inside containers

---

## Getting Started

### 1. Clone the repo

```bash
git clone <your-repo-url>
cd <repo-folder>
```

### 2. Set up environment variables

A `.env` file is already included at the root with the Azure SAS token:

```env
AZURE_URL=https://tillachallenge.blob.core.windows.net/challenge-data?sp=rl&st=2026-04-02T01:03:47Z&se=2026-09-01T09:18:47Z&spr=https&sv=2024-11-04&sr=c&sig=myoBGFQxPv2rkhWfvqNxF9HgcSlTODdzl4jqvZv0ALw%3D
```

> No changes needed — the token is valid until September 2026.

### 3. Run the app

```bash
docker compose up --build
```

This will:
- Start a PostgreSQL database
- Run Prisma migrations automatically
- Start the NestJS backend (runs ETL on boot, then serves GraphQL)
- Start the React frontend via nginx

### 4. Access the app

| Service | URL |
|---|---|
| React Dashboard | http://localhost:5173 |
| GraphQL Playground | http://localhost:3000/graphql |

---

## How the ETL Works

On every backend startup, the `EtlService`:

1. Connects to the Azure Blob Storage container using the SAS token
2. Lists all blobs in the container
3. Downloads each file and detects its format (`.xlsx` or `.json`)
4. Passes each row through a `transform()` function that:
   - Normalises field names across different client data shapes (e.g. `locode`, `unLocCode`, `portCode`)
   - Validates that mandatory fields are present (`portName`, `locode`, `latitude`, `longitude`)
   - Rejects rows with missing or non-numeric coordinates
   - Derives `countryIso` from the first two characters of the locode (UN Locode standard)
   - Maps timezone from `timezone` or `appTimeZone` fields
5. Upserts each valid row into the database using `locode` as the unique key — ensuring no duplicates

Invalid rows are silently skipped and do not affect the rest of the import.

---

## Database Schema

```prisma
model Seaport {
  id          String   @id @default(uuid())
  portName    String
  locode      String   @unique
  latitude    Float
  longitude   Float
  timezone    String?
  countryIso  String?
  createdAt   DateTime @default(now())
}
```

`locode` is the unique constraint — upserts will update existing records if data changes upstream.

---

## GraphQL API

**Endpoint:** `http://localhost:3000/graphql`

**Query:**
```graphql
query {
  seaports {
    id
    portName
    locode
    latitude
    longitude
    countryIso
  }
}
```

You can also explore the schema interactively via the Apollo Sandbox at the same URL.

---

## Project Structure

```
.
├── backend/
│   ├── src/
│   │   ├── etl/           # ETL service — Azure sync logic
│   │   ├── seaport/       # GraphQL resolver, service, model
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── prisma/
│   │   └── schema.prisma
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.tsx        # Main dashboard component
│   │   └── graphql.ts     # GraphQL query definitions
│   └── Dockerfile
├── docker-compose.yml
└── .env
```

---

## Extra Questions

### What are some edge cases you would take care of before shipping to production?

A few things stand out to me right away.

First, running the ETL on every backend startup feels a bit risky. If Azure is slow or temporarily unavailable, your whole API could fail to come up, which isn’t ideal. I’d probably separate that out into a scheduled job so the API stays reliable even if the data sync has issues.

I’d also think about failure isolation. Right now, if one file causes an error midway through processing, it could interrupt the whole pipeline. In practice, I’d want each file to be handled independently so one bad dataset doesn’t block everything else, and I’d log failures clearly so we can debug later.

On the data side, validation could be tightened up a bit. For example, latitude and longitude are checked for NaN, but technically valid numbers like 999 would still pass. Adding proper range checks would prevent bad data from slipping in silently.

Same idea with locodes — they follow a pretty well-defined format, so validating that upfront would help keep the dataset clean instead of relying purely on upstream correctness.

Timezone handling is another small but important detail. Right now it’s stored as-is, but I’d want to make sure it matches a valid IANA timezone. Otherwise, you might end up with inconsistent values that are hard to use later.

And finally, secrets management. Having the SAS token in the repo is fine for a take-home project, but in a real environment I’d move that into something like a secrets manager and inject it at runtime.

---

### How would you scale this to handle high amounts of traffic?

At the moment, the API is pretty straightforward — it just returns all seaports in one go. That works fine for small datasets, but it won’t hold up if the data grows or traffic increases. I’d start by adding pagination and some basic filtering so clients aren’t pulling everything every time.

Caching would also make a big difference. Since seaport data doesn’t change that frequently, putting something like Redis in front of the database for common queries could take a lot of pressure off.

For the ETL side, the current approach loads and processes everything in memory, which is fine at this scale. But if the files get large, I’d switch to streaming and batch database writes to keep memory usage predictable and improve performance.

Longer term, I’d probably decouple the ETL entirely from the API service. Running it as a scheduled job or event-driven function makes it easier to scale independently and keeps the API focused purely on serving requests.

On the database side, adding read replicas and connection pooling would help handle higher concurrency. And the frontend is already in a good place — since it’s a static build, putting it behind a CDN would make it scale almost effortlessly.

---

### What's important for you to work well in a fully remote team?

For me, the biggest thing is being intentional about communication.

When you’re remote, people don’t have the background context of what you’re doing unless you share it. So I try to explain not just what I’m doing, but why, especially for decisions that might not be obvious later.

I also try to default to async communication — writing things in a way that someone can pick up and understand without needing a meeting. That said, I’m not dogmatic about it. If something is going back and forth too much, I’d rather just jump on a quick call and unblock it.

Ownership matters a lot too. Remote teams work best when people are trusted to take responsibility for their work, and I try to reflect that by being proactive and following things through end-to-end.

And finally, documentation. It doesn’t have to be perfect, but having enough written context — whether it’s a README or just a clear PR description — makes a huge difference for team velocity.
