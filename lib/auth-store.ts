import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import path from "node:path"

export type Account = {
  id: string
  name: string
  email: string
  role: string
  salt: string
  passwordHash: string
  createdAt: string
}

export type Session = { tokenHash: string; accountId: string; expiresAt: number }
export type RepositoryRecord = {
  id: string
  accountId: string
  provider: "github" | "gitlab"
  name: string
  fullName: string
  url: string
  defaultBranch: string
  language: string | null
  description: string | null
  visibility: "private" | "public"
  stars: number
  updatedAt: string
  connectedAt: string
}

const dataDirectory = process.env.SDLM_DATA_DIR || path.join(process.cwd(), ".data")
export const SESSION_COOKIE_NAME = "sdlm_session"

async function readStore<T>(name: string): Promise<T[]> {
  try {
    return JSON.parse(await readFile(path.join(dataDirectory, name), "utf8")) as T[]
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
}

async function writeStore<T>(name: string, records: T[]) {
  await mkdir(dataDirectory, { recursive: true })
  const destination = path.join(dataDirectory, name)
  const temporary = `${destination}.${randomUUID()}.tmp`
  await writeFile(temporary, JSON.stringify(records, null, 2), { mode: 0o600 })
  await rename(temporary, destination)
}

export const getAccounts = () => readStore<Account>("accounts.json")
export const saveAccounts = (accounts: Account[]) => writeStore("accounts.json", accounts)
export const getSessions = () => readStore<Session>("sessions.json")
export const saveSessions = (sessions: Session[]) => writeStore("sessions.json", sessions)
export const getRepositories = () => readStore<RepositoryRecord>("repositories.json")
export const saveRepositories = (repositories: RepositoryRecord[]) => writeStore("repositories.json", repositories)
