/**
 * Client for the student registry that Cygnet serves to other SCCS services.
 *
 * Clubs signs in to it as itself: Keycloak issues its own client a short-lived
 * token, and Cygnet checks that token for the registry-reader role. Students
 * who hid their Cygnet profile are never returned.
 */

const TIMEOUT_MS = 5_000;
/** Renew tokens slightly early so one cannot expire in flight. */
const TOKEN_MARGIN_MS = 30_000;

export type RegistryStudent = { uid: string; name: string; classYear: string };

export type RegistrySummary = {
  total: number;
  classYears: { year: string; count: number }[];
  other: number;
};

export class RegistryError extends Error {
  constructor(public readonly status: number) {
    super(`Registry returned ${status}`);
    this.name = "RegistryError";
  }
}

/** What to tell an administrator when a registry call failed. */
export function registryErrorMessage(error: unknown) {
  return error instanceof RegistryError && error.status === 403
    ? "Swat Clubs doesn't have access to the student registry. Ask SCCS to check its Keycloak role."
    : "The student registry isn't responding. Try again in a moment.";
}

export function registryEnabled() {
  return Boolean(process.env.REGISTRY_URL);
}

let token: { value: string; expiresAt: number } | null = null;
let pendingToken: Promise<string> | null = null;

async function requestToken(): Promise<string> {
  const issuer = process.env.AUTH_KEYCLOAK_ISSUER;
  const clientId = process.env.AUTH_KEYCLOAK_ID;
  const clientSecret = process.env.AUTH_KEYCLOAK_SECRET;
  if (!issuer || !clientId || !clientSecret) {
    throw new Error("Keycloak is not configured");
  }
  const response = await fetch(
    `${issuer.replace(/\/$/, "")}/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(`Keycloak refused a service token (${response.status})`);
  }
  const body = (await response.json()) as Record<string, unknown>;
  if (typeof body.access_token !== "string") {
    throw new Error("Keycloak returned no service token");
  }
  const lifetime = typeof body.expires_in === "number" ? body.expires_in : 60;
  token = {
    value: body.access_token,
    expiresAt: Date.now() + lifetime * 1000 - TOKEN_MARGIN_MS,
  };
  return token.value;
}

/** Concurrent callers share one token request. */
function serviceToken(): Promise<string> {
  if (token && Date.now() < token.expiresAt) return Promise.resolve(token.value);
  pendingToken ??= requestToken().finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

async function callRegistry(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  const base = process.env.REGISTRY_URL;
  if (!base) throw new Error("REGISTRY_URL is not configured");
  const send = async () =>
    fetch(`${base.replace(/\/$/, "")}/api/registry/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${await serviceToken()}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.any([
        AbortSignal.timeout(TIMEOUT_MS),
        ...(signal ? [signal] : []),
      ]),
    });

  let response = await send();
  if (response.status === 401) {
    // The realm rotated its keys or ended the session: renew once.
    token = null;
    response = await send();
  }
  if (!response.ok) throw new RegistryError(response.status);
  return response.json();
}

function isStudent(value: unknown): value is RegistryStudent {
  const student = value as Partial<RegistryStudent> | null;
  return (
    typeof student?.uid === "string" &&
    typeof student.name === "string" &&
    typeof student.classYear === "string"
  );
}

function studentsFrom(body: unknown): RegistryStudent[] {
  const students = (body as { students?: unknown } | null)?.students;
  if (!Array.isArray(students) || !students.every(isStudent)) {
    throw new Error("Registry returned an invalid response");
  }
  return students;
}

export async function searchStudents(
  query: string,
  { limit = 8, signal }: { limit?: number; signal?: AbortSignal } = {},
): Promise<RegistryStudent[]> {
  return studentsFrom(
    await callRegistry("students/search", { query, limit }, signal),
  );
}

/** One current student by uid, or null if unknown or hidden. */
export async function findStudent(uid: string): Promise<RegistryStudent | null> {
  const [student] = studentsFrom(
    await callRegistry("students/lookup", { uids: [uid] }),
  );
  return student ?? null;
}

export async function getRegistrySummary(): Promise<RegistrySummary> {
  const body = (await callRegistry("summary")) as Partial<RegistrySummary> | null;
  if (
    typeof body?.total !== "number" ||
    typeof body.other !== "number" ||
    !Array.isArray(body.classYears) ||
    !body.classYears.every(
      (row) => typeof row?.year === "string" && typeof row.count === "number",
    )
  ) {
    throw new Error("Registry returned an invalid summary");
  }
  return body as RegistrySummary;
}
