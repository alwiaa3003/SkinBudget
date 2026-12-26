import { connection } from "next/server";
import { db } from "@/lib/db";
import { handleCleanupRequest } from "@/server/cron";

export async function GET(request: Request) {
  await connection();
  return handleCleanupRequest(request, db);
}
